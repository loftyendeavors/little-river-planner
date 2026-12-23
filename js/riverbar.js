/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Scout. A draft belongs to one plan revision and one day. Only an explicit
   press on the reviewed change can call a planner edit. */
(function (root) {
  'use strict';
  const A = root.LRFApp,
    F = root.LRFFind,
    actions = root.LRFRiverActions;
  const get = id => document.getElementById('p' + id);
  const box = get('input'),
    body = get('body'),
    bar = get('ocket'),
    pill = get('river');
  const topics = {
    tasks: 'sow',
    harvest: 'sow',
    stock: 'seeds',
    forecast: 'harvest',
    orders: 'orders',
    map: 'map',
    nursery: 'trays',
    crops: 'assume',
    water: 'water',
    climate: 'climate',
  };
  const examples = [
    ['Daily briefing', 'Daily briefing'],
    ['House crop plan', 'Crop plan'],
    ['Crop fit', 'Crop fit'],
    ['Crop steering', 'Crop steering'],
    ['Why this week’s water plan?', 'Why this week’s water plan?'],
    ['Disease risk', 'Disease risk'],
    ['Feed links', 'Feed links'],
    ['Record a harvest', 'I picked '],
    ['Count seed stock', 'Count '],
    ['Complete a task', 'I sowed '],
    ['Move a task', 'Delay sow '],
    ['Skip a task', 'Skip sow '],
    ['Add a task note', 'Task note sow '],
    ['Add a Walk job', 'Remind me to check '],
    ['Edit a planting', 'Set planting length in '],
  ];
  const paths = {
    close: 'M6 6l12 12M18 6 6 18',
    mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4M9 22h6',
    send: 'M12 20V4m-7 7 7-7 7 7',
    stop: 'M6 6h12v12H6Z',
  };
  function icon(id, key) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', paths[key]);
    svg.append(path);
    get(id).replaceChildren(svg);
  }
  let pending, request, stopVoice, anchor, lastStep;
  function add(tag, text, parent = body) {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  }
  function button(name, fn, detail, primary) {
    const node = add('button', name);
    node.type = 'button';
    if (detail) add('small', detail, node);
    if (primary) node.className = 'river-confirm';
    node.onclick = () => {
      if (!node.isConnected || bar.hidden || node.disabled) return;
      stopVoice?.();
      fn();
    };
    return node;
  }
  function place() {
    if (bar.hidden) return;
    const rect = pill.getBoundingClientRect(),
      vp = root.visualViewport;
    const top = Math.max((vp?.offsetTop || 0) + 4, rect.top - 3);
    bar.style.top = top + 'px';
    bar.style.right = Math.max(8, innerWidth - rect.right) + 'px';
    bar.style.maxHeight = Math.max(120, (vp?.height || innerHeight) + (vp?.offsetTop || 0) - top - 10) + 'px';
  }
  let growing = false;
  function clear() {
    growing = false;
    root.LRFScoutDay.stop();
    request?.abort();
    request = null;
    body.replaceChildren();
    get('sheet').scrollTop = 0;
    get('sheet').hidden = true;
  }
  function frame(title, note) {
    clear();
    pending = null;
    get('sheet').hidden = false;
    if (title) add('strong', title);
    if (note) add('p', note);
  }
  function update() {
    get('send').hidden = !box.value.trim();
    get('mic').hidden = !get('send').hidden;
  }
  function open() {
    bar.hidden = get('card').hidden = false;
    pill.parentElement.dataset.asking = 'true';
    document.querySelector('.top').classList.add('river-active');
    get('mark').setAttribute('aria-expanded', 'true');
    place();
    box.focus();
    update();
  }
  function close(focus = true) {
    stopVoice?.();
    clear();
    pending = null;
    box.value = '';
    bar.hidden = get('card').hidden = true;
    delete pill.parentElement.dataset.asking;
    document.querySelector('.top').classList.remove('river-active');
    get('mark').setAttribute('aria-expanded', 'false');
    if (focus) get('mark').focus({ preventScroll: true });
  }
  function go(id) {
    close();
    if (!F.riverGo(id)) {
      open();
      frame('Unavailable', 'Check which features are enabled.');
    }
  }
  function offer(route) {
    if (route) button(route.name, () => go(route.id));
  }
  function suggest(all = false) {
    clear();
    update();
    const q = actions.norm(box.value);
    if (!q && !all) {
      if (pending) review(pending.draft, pending);
      return;
    }
    get('sheet').hidden = false;
    if (pending) {
      add('p', 'Press Enter to review your correction.');
      return;
    }
    const routes = F.riverRoutes();
    const target = root.LRFRiverNav.request(box.value);
    const items = examples.filter(([name, start]) => {
      if (!all && !actions.norm(name + ' ' + start).includes(q)) return false;
      const insight = root.LRFScoutGrow.request(start);
      return !insight || root.LRFScoutGrow.offered(insight.index, A);
    });
    for (const [name, start] of items.slice(0, all ? items.length : 2)) {
      button(name, () => {
        clear();
        box.value = start;
        update();
        box.focus();
      });
    }
    routes
      .filter(r => all || target.id === r.id || actions.norm(r.name).includes(q))
      .slice(0, all ? routes.length : 3)
      .forEach(offer);
    if (!body.childElementCount)
      button('Ask Scout', submit, service() && 'What the planner can’t answer goes to Anthropic, through your Cloudflare account, with only the farm records it needs.');
  }
  function stamp() {
    return { plan: A.state.plan, map: +A.state.date, day: A.today(), source: A.linkService()?.base };
  }
  function fresh(s) {
    return (
      s.plan === A.state.plan &&
      s.map === +A.state.date &&
      s.day === A.today() &&
      s.source === A.linkService()?.base &&
      A.state.ready &&
      !A.state.unreadable
    );
  }
  const stale = () => frame('The plan or date changed', 'Ask again to review the current values.');
  function undo(step) {
    if (step && lastStep === step && A.undo({ forStep: step, quiet: true })) {
      lastStep = null;
      frame('Change undone');
    } else frame('Check Undo in the planner', 'This is no longer the last change.');
  }
  function commit(previous) {
    if (previous !== pending || box.value.trim() || !fresh(previous)) return stale();
    const { draft, info } = previous,
      next = actions.plan(draft);
    if (
      !next.apply ||
      next.key !== info.key ||
      JSON.stringify(next.rows) !== JSON.stringify(info.rows) ||
      next.warning !== info.warning ||
      next.source !== info.source
    )
      return stale();
    frame('Applying change…');
    const before = A.state.undo.at(-1);
    try {
      const result = next.apply(),
        step = A.state.undo.at(-1);
      if (before === step)
        return frame('Nothing changed', result?.refused || A.lastChange()?.text || 'Check this change in the planner.');
      if (!next.verify()) return frame('Check the change in the planner', 'Review the record before trying again.');
      lastStep = step;
      frame('Applied to the plan', A.lastChange()?.stored === false ? 'Saving failed. Check Backup before leaving.' : next.heading);
      button('Undo', () => undo(step));
      offer(F.riverRoutes().find(r => r.id === 'view:' + next.page));
    } catch (_) {
      frame('Check the planner', 'I could not verify the change. Review the record before retrying.');
    }
  }
  function review(draft, state) {
    if (!fresh(state)) return stale();
    const info = actions.plan(draft);
    if (info.navigate) {
      close();
      info.navigate();
      return;
    }
    frame(info.heading, info.hint);
    if (info.apply || info.slot) pending = { ...state, draft, info };
    const current = pending;
    for (const choice of info.choices || []) {
      button(choice.label, () => review({ ...draft, [choice.field]: choice.value }, current), choice.detail);
    }
    for (const [name, value] of info.rows || []) {
      const row = add('div', '');
      add('span', name, row);
      add('b', value, row);
    }
    if (info.source) add('small', info.source);
    if (info.warning) add('p', info.warning);
    if (info.apply) button('Confirm · ' + info.heading, () => commit(current), '', true);
    if (current)
      button('Cancel', () => {
        pending = null;
        clear();
        box.focus();
      });
    else
      offer(
        F.riverRoutes().find(
          r =>
            r.id ===
            'view:' +
              (draft.kind === 'count' ? 'seeds' : draft.kind === 'planting' ? 'map' : draft.kind === 'harvest' ? 'harvest' : 'sow')
        )
      );
  }

  // Sending a question the planner can't settle is the permission: for those words and the few records they need
  // (js/scoutreads.js), once (owner's word, Dec 22, 2026). No automatic retry, history, identifiers, plan or route list in the body.
  // A spoken clip goes by itself, to be written down (writeDown below), and never with a question.
  function service() {
    const s = A.linkService();
    return A.sync()?.riverEnabled?.() && /^https:\/\/lrf-plan-sync\.[a-z0-9-]+\.workers\.dev$/.test(s?.base) ? s : null;
  }
  // Nobody looks the words over before they go, so words that hold a customer, a customer's request or money stay here.
  // A customer is known by any telling word of the name, as a grower would shorten it. Common words, and the farm's own
  // gardens, crops and varieties, tell nothing unless the whole name is said.
  const NUMBER = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)';
  const MONEY = new RegExp(
    '[$¢]|\\b(?:dollars?|bucks|cents)\\b|\\b' + NUMBER + ' ?(?:each|apiece|(?:an?|per|the|/) ?(?:lbs?|pounds?|heads?|bunch(?:es)?|cases?|box(?:es)?|pints?|quarts?|bags?|stems?|ounces?|oz)|/ ?(?:lbs?|pounds?|ea))\\b' +
      '|(?=.*\\b' + NUMBER + '\\b).*\\b(?:prices?|priced|pric(?:ey|ing)|charg(?:e|es|ed|ing)|sell(?:s|ing)?|sold|worth|pay(?:s|ing)?|paid|costs?|fair|owes?|owed)\\b',
    'i'
  );
  const COMMON = new Set(
    'the and restaurant restaurants group inn cafe bistro kitchen bar bars grill grille market markets club hotel resort house houses farm farms garden gardens field beach table food foods fresh local green water north south east west little big new old cape cod island river llc inc company catering private chef chefs'.split(' ')
  );
  function keptHere(text) {
    if (MONEY.test(text) || /\b(?:chef|restaurant|customer|buyer)s?\b/i.test(text)) return true;
    const plan = A.state.plan,
      parts = name => actions.norm(name).split(' ').filter(Boolean),
      said = parts(text),
      saidWord = w => said.includes(w) || said.includes(w + 's');
    const eng = A.seenEngine();
    const own = new Set([...plan.gardens, ...plan.varieties, ...plan.varieties.map(v => eng.crop(v.cropId))].flatMap(x => parts(x?.name)));
    return [...(plan.customers || []).map(c => c?.name), ...(plan.lrfNext?.buyerDemand || []).map(d => d?.buyer)].some(name => {
      const words = parts(name);
      return (
        (words.length && (' ' + said.join(' ') + ' ').includes(' ' + words.join(' ') + ' ')) ||
        words.some(w => w.length > 2 && !COMMON.has(w) && !own.has(w) && !own.has(w.replace(/e?s$/, '')) && saidWord(w))
      );
    });
  }
  const SONNET = 'claude-sonnet-5.6';
  // Who answered and who was sent the words. The service turns to its older AI when Claude Sonnet can't answer; Claude may have had the words by then.
  const sentTo = (sonnet, claude) =>
    sonnet
      ? 'Sent to Anthropic through Cloudflare: '
      : 'Answered by gpt-oss-120b on Cloudflare. ' + (claude ? 'Sent there and to Anthropic: ' : 'Sent there: ');
  function search(query) {
    button('Search the planner', () => {
      close();
      F.ask(query);
    });
  }
  async function cloud(text, query, state) {
    const s = service();
    if (!fresh(state) || !s) return stale();
    frame('Scout is looking…');
    const ctl = (request = new AbortController());
    const timer = setTimeout(() => ctl.abort(), 45000);
    const reads = [];
    let last = false,
      older = false,   // Claude was slow in this question, so the rest of it goes to the older AI
      claude = false;   // whether any of it may have reached Claude
    try {
      let data;
      for (;;) {
        const res = await fetch(s.base + '/river', {
          method: 'POST',
          signal: ctl.signal,
          redirect: 'error',
          credentials: 'omit',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          headers: { Authorization: 'Bearer ' + s.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, today: state.day, reads, ...(last ? { last } : {}), ...(older ? { older } : {}) }),
        });
        data = await res.json();
        if (request !== ctl) return;
        if (ctl.signal.aborted) throw Error();
        if (!fresh(state) || service()?.base !== s.base) return stale();
        if (res.status === 429) {
          frame('Daily AI limit reached', 'Local commands still work.');
          return search(query);
        }
        if (!res.ok) throw Error();
        older = older || data.first === 'slow';
        if (data.model === SONNET || (data.first && !['credits', 'budget'].includes(data.first))) claude = true;
        if (!data.look || last) break;
        // The AI names a record; the planner reads it here and sends that one back. Asking twice for the same one ends the looking.
        const got = await root.LRFScoutReads.read(data.look);
        if (request !== ctl) return;
        if (!fresh(state)) return stale();
        if (!got) throw Error();
        if (reads.some(r => JSON.stringify(r) === JSON.stringify(got))) last = true;
        else reads.push(got);
        if (reads.length >= 3) last = true;
      }
      if (typeof data.answer !== 'string' || data.answer.length > 480) throw Error();
      frame(reads.some(r => !r.gap) ? 'Scout · From your records' : 'Scout · Advice only', data.answer);
      add('small', sentTo(data.model === SONNET, claude) + (reads.length ? 'your question and ' + reads.map(root.LRFScoutReads.told).join(', ') : 'your question only') + '. Nothing was changed.');
      // A suggested workflow can be opened deliberately. Re-read every
      // parameter locally from the submitted words, never from the answer.
      if (data.topic === 'recordHarvest' || data.topic === 'countSeeds') {
        const kind = data.topic === 'recordHarvest' ? 'harvest' : 'count';
        const draft = actions.told(text, kind) && actions.parse(text, kind);
        if (draft && draft.qty != null && !draft.invalid)
          button(kind === 'count' ? 'Review seed count' : 'Review harvest', async () => {
            frame('Checking the plan…');
            const load = (request = new AbortController());
            if (kind === 'count') await A.loadInventory();
            if (!load.signal.aborted) review(draft, state);
          });
      }
      if (Object.hasOwn(topics, data.topic)) offer(F.riverRoutes().find(r => r.id === 'view:' + topics[data.topic]));
      search(query);
    } catch (_) {
      if (request === ctl && !bar.hidden) {
        frame('AI unavailable', 'Local commands still work.');
        search(query);
      }
    } finally {
      clearTimeout(timer);
    }
  }
  function unfamiliar(text, query, state, routes) {
    const kept = service() && keptHere(text);
    // Asked to find or go somewhere, Scout searches; anything else goes straight to its AI.
    if (service() && !kept && !/^(?:please )?(?:find|search|look up|go to|take me to)\b/.test(actions.norm(text))) return cloud(text, query, state);
    frame('Find in the planner', text);
    if (kept) add('p', 'Not sent to Scout’s AI: customers, their orders and prices stay in the planner.');
    search(query);
    button('All actions', () => suggest(true));
    const ctl = (request = new AbortController());
    root.LRFRiverNav.suggest(root.LanguageModel, text, routes, ctl.signal).then(id => {
      if (id && !ctl.signal.aborted && fresh(state)) offer(routes.find(r => r.id === id));
    });
  }
  function briefing(opts, state, offset = 0, list = opts.list) {
    if (!fresh(state)) return stale();
    const route = 'tasks:' + opts.when + ':' + opts.scope;
    if (!F.riverRoutes().some(r => r.id === route)) return frame('Tasks are unavailable.');
    const day = root.LRFScoutDay,
      data = day.read(opts);
    const page = day.page(data, offset);
    frame(
      data.heading,
      data.count + (data.done ? ' · ' + data.done + ' done' : '') + (data.late ? ' · ' + data.late + ' earlier' : '')
    );
    box.blur();
    let speaking;
    const play = () => {
      if (!fresh(state)) return stale();
      if (speaking.textContent === 'Stop') return day.stop();
      day.speak(list && page.items.length ? page.speech : data.summary, speaking);
    };
    speaking = button('Listen', play);
    if (list) {
      for (const item of page.items) {
        add('strong', item.title);
        add('small', item.detail);
      }
      if (page.more) button('Next jobs', () => briefing(opts, state, offset + 3, true));
      if (offset) button('Previous jobs', () => briefing(opts, state, offset - 3, true));
      button('Day at a glance', () => briefing(opts, state, 0, false));
    } else {
      for (const group of data.groups) {
        const label = group.id === 'field' ? 'Field' : 'Nursery';
        button(
          label + ' · ' + group.rows.length,
          () => briefing({ ...opts, scope: group.id }, state, 0, true),
          [...new Set(group.rows.map(t => t.title))].slice(0, 3).join(' · ')
        );
      }
      if (data.rows.length) button('Read my tasks', () => briefing(opts, state, 0, true));
    }
    button('Open Tasks', () => (fresh(state) ? go(route) : stale()));
    play();
  }
  function grow(req, state, id, date) {
    if (!fresh(state)) return stale();
    let data;
    try {
      data = root.LRFScoutGrow.read(req, A, id, date);
    } catch {
      return frame('Check the crop plan', 'I could not read the house. Review the planting and try again.');
    }
    frame(data.title);
    growing = true;
    box.blur();
    for (const line of data.lines) add('p', line);
    for (const opt of data.options || []) {
      button(opt.label, () => grow({ ...req, today: !opt.date && req.today, index: opt.index ?? req.index }, state, opt.id, opt.date));
    }
    const route = F.riverRoutes().find(r => r.id === 'view:' + data.page);
    if (!route) return;
    const onMap = data.page === 'map' && data.day && data.day !== root.LRFEngine.d2s(A.state.date);
    if (onMap && Number(data.day.slice(0,4)) !== A.planYear()) return;
    button('Open ' + route.name + (onMap ? ' · ' + data.day : ''), () => {
      if (!fresh(state)) return stale();
      if (onMap) A.setDate(root.LRFEngine.s2d(data.day));
      go(route.id);
    });
  }
  async function submit() {
    const text = box.value.trim();
    if (!text) return;
    const previous = pending;
    box.value = '';
    update();
    stopVoice?.();
    if (!A.state.ready || A.state.unreadable) return frame('Open a readable plan first');
    const state = stamp(),
      q = actions.norm(text);
    if (q === 'cancel') return close();
    if (previous && !fresh(previous)) return stale();
    if (previous && /^(?:yes|confirm|save|ok|do it)$/.test(q)) return review(previous.draft, previous);
    const insight = root.LRFScoutGrow.request(text);
    if (insight && !previous) return grow(insight, state);
    const daily = root.LRFScoutDay.request(text);
    if (daily && !previous) return briefing(daily, state);
    const target = root.LRFRiverNav.request(text),
      routes = F.riverRoutes();
    const route = routes.find(r => r.id === target.id || actions.norm(r.name) === actions.norm(target.query));
    if (route) return go(route.id);
    if (
      /\b(?:invoice|invoices|email|send|approve|charge|pay|turn on|turn off|pump|valve|controller|irrigate|run irrigation|start watering|delete|erase)\b/.test(
        q
      ) ||
      /^(?:text|message|call|phone|notify|tell) (?!me\b|us\b|out\b|the crew\b|my crew\b)/.test(q) ||
      /^(?:turn|crank|raise|lower|set|open|close|start|stop|run) .*\b(?:heat|heaters?|heating|vents?|fans?|louvers?|drip|thermostat|boiler)\b/.test(q) ||
      /^(?:turn|crank|raise|lower|set) (?:the )?(?:house|greenhouse|tunnel|glass house|plug house)\b.*\b(?:up|down|to \d+|\d+ ?(?:degrees?|f))\b/.test(q)
    ) {
      frame('No action taken', 'Use the planner controls for this request.');
      offer(routes.find(r => r.id === (/water|valve|pump|irrigat|controller/.test(q) ? 'view:water' : 'view:orders')));
      return;
    }
    if (actions.verb(text) === 'menu') {
      pending = null;
      suggest(true);
      return;
    }
    if (['undo', 'redo'].includes(actions.verb(text))) {
      frame('Recent changes', 'Use the planner’s history for other changes.');
      if (q.startsWith('undo') && lastStep && A.state.undo.at(-1) === lastStep) button('Undo ' + lastStep.label, () => undo(lastStep));
      return;
    }
    const read = root.LRFRiver.parse(text);
    let draft = actions.parse(text);
    if (!draft && previous && !read) draft = actions.revise(previous.draft, text, previous.info);
    if (draft?.kind === 'done' || draft?.kind === 'count' || read?.name === 'seed_stock') {
      frame('Checking seed inventory…');
      const ctl = (request = new AbortController());
      await A.loadInventory();
      if (ctl.signal.aborted) return;
      if (!fresh(state)) return stale();
    }
    if (draft) return review(draft, state);
    if (read?.name === 'seed_stock') {
      frame('Seed stock');
      for (const row of root.LRFRiver.results(F.river.call(read.name, read.args))) {
        add('p', row.name);
        add('small', row.detail);
      }
      return;
    }
    if (routes.some(r => r.id === 'view:map')) {
      const bed = root.LRFRiverWalk.resolve(text, A.seenEngine(), anchor?.plan === state.plan ? anchor.id : null, A.state.date);
      if (bed?.gap) return frame('I don’t have that', bed.message);
      if (bed?.gardens) {
        frame('Which garden?', bed.message);
        for (const name of bed.gardens)
          button(name, () => {
            box.value = name + ' bed ' + bed.bed;
            submit();
          });
        return;
      }
      if (bed?.id) {
        anchor = { plan: state.plan, id: bed.id };
        frame(bed.name, bed.detail);
        for (const line of bed.lines) add('p', line);
        button('Show on Map', () => {
          if (!fresh(state)) return stale();
          go('view:map');
          root.LRFCard.openBedFromMap(bed.id);
        });
        return;
      }
    }
    unfamiliar(text, target.query, state, routes);
  }
  function micOn(on) {
    icon('mic', on ? 'stop' : 'mic');
    get('mic').setAttribute('aria-pressed', String(on));
    get('mic').setAttribute('aria-label', on ? 'Stop listening' : 'Speak to Scout');
  }
  // A message on the way to the grower's words. Unlike an answer, it leaves a change waiting for review where it was, so a correction can be spoken.
  function meanwhile(title, note) {
    const kept = pending;
    frame(title, note);
    pending = kept;
  }
  // What was said waits in the box to be checked and sent. A phone's box shows only the end of a long sentence, so there it is written out below too.
  function heard(text) {
    clear();
    box.value = text;
    update();
    box.focus();
    if (box.scrollWidth > box.clientWidth) meanwhile('Check the words, then send', text);
  }
  // A device with no speech of its own sends one clip to the farm's own Cloudflare service, asked once on each device.
  const SPOKEN = 'lrf-scout-clips';
  let agreed = false;   // for this visit, where the browser keeps nothing
  let writing = null;   // the request that is writing a clip down
  function speakAway(note) {
    if (!service() || !root.LRFRiverWalk.canRecord()) return meanwhile('On-device speech unavailable', note);
    try {
      agreed = agreed || root.localStorage.getItem(SPOKEN) === 'yes';
    } catch {}
    if (agreed) return record();
    meanwhile('Speak to Scout on this device?', 'This device can’t write down speech by itself. A recording of what you say goes to your farm’s Cloudflare account to be written down, and isn’t kept. Scout asks this once.');
    button('Use the microphone', () => {
      agreed = true;
      try {
        root.localStorage.setItem(SPOKEN, 'yes');
      } catch {}
      record();
    });
  }
  // A microphone never comes on in a tab the grower has left, while Chrome was fetching or a message was up.
  const comeBack = () => meanwhile('Speech is ready', 'Press the microphone to speak.');
  function record() {
    if (document.hidden) return comeBack();
    meanwhile('Starting the microphone…');
    micOn(true);
    stopVoice = root.LRFRiverWalk.record(
      () => meanwhile('Listening…', 'Press the square when you have finished. Up to 20 seconds.'),
      writeDown,
      reason => {
        stopVoice = null;
        micOn(false);
        if (reason) meanwhile('Microphone off', reason);
        else clear();
      }
    );
  }
  async function writeDown(clip) {
    const s = service();
    if (bar.hidden) return;
    if (!s) return meanwhile('Speech unavailable', 'Type your request here.');
    if (!clip.size) return meanwhile('No words heard', 'Press the microphone to try again, or type your request.');
    meanwhile('Writing it down…');
    const ctl = (request = writing = new AbortController());
    const timer = setTimeout(() => ctl.abort(), 45000);
    try {
      const res = await fetch(s.base + '/listen', {
        method: 'POST',
        signal: ctl.signal,
        redirect: 'error',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        headers: { Authorization: 'Bearer ' + s.key, 'Content-Type': clip.type },
        body: clip,
      });
      const data = await res.json();
      if (request !== ctl) return;
      if (ctl.signal.aborted) throw Error();
      if (res.status === 429) return meanwhile('Daily AI limit reached', 'Type your request here.');
      if (res.status === 413 || res.status === 422) return meanwhile('Try a shorter request');
      if (!res.ok || typeof data.text !== 'string') throw Error();
      if (!data.text) return meanwhile('No words heard', 'Press the microphone to try again, or type your request.');
      heard(data.text);
    } catch (_) {
      if (request === ctl && !bar.hidden) meanwhile('Speech unavailable', 'Type your request here, or try again in a moment.');
    } finally {
      clearTimeout(timer);
    }
  }
  async function listen() {
    // the second press: a clip is sent to be written down; on-device listening just stops
    if (stopVoice) return (stopVoice.finish || stopVoice)();
    // a press while the words are on their way would throw them away; typing, Escape and closing still do
    if (request && request === writing) return;
    const Recognition = root.SpeechRecognition || root.webkitSpeechRecognition;
    clear();
    const ctl = (request = new AbortController());
    const ready = await root.LRFRiverWalk.state(Recognition);
    if (ctl.signal.aborted) return;
    // The first press on a computer whose Chrome lacks its English speech pack gets it (once), then listens. The press
    // itself is what lets Chrome fetch it.
    if (ready === 'downloadable' || ready === 'downloading') {
      meanwhile('Getting speech ready…', 'First time on this computer only. Chrome is adding English speech, so Scout can listen without sending anything.');
      const wait = (request = new AbortController());   // the message above cleared the last one; a new request or Escape aborts this
      const ok = await root.LRFRiverWalk.install(Recognition);
      if (wait.signal.aborted || bar.hidden) return;
      if (ok && document.hidden) return comeBack();
      return ok ? listen() : speakAway('Chrome could not add English speech. Type your request here, or use your computer’s own dictation.');
    }
    if (ready !== 'available') return speakAway('Type your request here, or use your device’s own dictation.');
    micOn(true);
    stopVoice = root.LRFRiverWalk.listen(
      Recognition,
      text => {
        stopVoice();
        if (text.length > box.maxLength) return frame('Try a shorter request');
        heard(text);
      },
      reason => {
        stopVoice = null;
        micOn(false);
        if (reason) frame('Microphone off', reason);
      }
    );
  }
  function init() {
    icon('voice', 'mic');
    icon('mic', 'mic');
    icon('send', 'send');
    icon('close', 'close');
    get('home').append(get('mark').firstElementChild.cloneNode(true));
    get('mark').onclick = open;
    get('voice').onclick = () => {
      open();
      listen();
    };
    get('mic').onclick = listen;
    get('close').onclick = () => close();
    get('home').onclick = () => box.focus();
    box.oninput = () => {
      stopVoice?.();
      suggest();
    };
    get('bar').onsubmit = event => {
      event.preventDefault();
      submit();
    };
    document.addEventListener(
      'keydown',
      e => {
        if (e.altKey && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
          e.preventDefault();
          open();
        } else if (!bar.hidden && e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      },
      true
    );
    document.addEventListener(
      'pointerdown',
      e => {
        if (!bar.hidden && !bar.contains(e.target) && !pill.contains(e.target)) close(false);
      },
      true
    );
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopVoice?.();
        root.LRFScoutDay.stop();
      }
    });
    for (const event of ['plan', 'date']) A.on(event, () => {
      root.LRFScoutDay.stop();
      if (growing) clear();
    });
    root.addEventListener('resize', place);
    root.visualViewport?.addEventListener('resize', place);
    root.visualViewport?.addEventListener('scroll', place);
  }
  root.LRFRiverBar = { init };
})(window);
