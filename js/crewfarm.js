/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The crew on the farm's page (#482): who works from a phone of their own, letting somebody in by a link, and taking them off. The sync service
 * keeps the list and each person's key (worker/lrf-plan-sync.js); the plan holds only the name the crew knows the grower by.
 *
 *   LRFCrewFarm.el       the card
 *   LRFCrewFarm.draw()   it says what is true now; the list is asked for again where it is no longer fresh
 *
 * A key is told once, as it is made, and is kept nowhere here: a link that is lost is replaced by a new one, which ends the old.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp;
  const P = root.LRFParts;
  const UI = root.LRFUI;
  const { h, toast } = UI;
  const FRESH = 15000;   // how long the list stands before it is asked for again, in ms
  const LONGEST = 40;   // letters of a name, as the service keeps it

  let people = null;   // as the service last told them, null before it has
  let askedAt = 0;
  let trouble = '';
  const crew = () => App.sync().crew;
  const owner = () => ((App.state.plan.lrfNext || {}).crew || {}).owner || '';
  const clean = text => text.replace(/\s+/g, ' ').trim().slice(0, LONGEST);
  const why = error => (error && error.kind === 'offline' ? 'There is no connection right now. Try again when there is.' : (error && error.message) || 'That did not work. Try again.');

  function seenWords(p) {
    if (!p.seen) return 'Link not opened yet';
    const at = new Date(p.seen);
    const today = at.toDateString() === new Date().toDateString();
    return `${today ? 'Today' : UI.day(at)}, ${root.LRFCrewToday.clock(p.seen)}`;
  }

  // ── the card ──
  const note = h('small');
  const rows = h('div');
  const el = h('section.np-card.np-farm-card.np-crew-farm', { 'aria-label': 'Crew', dataset: { hook: 'farm-crew' } }, h('header', h('h2', 'Crew'), note), rows);
  const face = name => h('span.np-crew-face', { 'aria-hidden': 'true' }, name ? name.charAt(0).toUpperCase() : P.icon('plus'));
  const row = (name, under, end, press, dataset) => h('button.np-farm-row.np-crew-row', { type: 'button', dataset, onclick: press }, face(under == null ? '' : name), h('span', h('b', name), under ? h('small', under) : null), end ? h('small', end) : null, P.icon('right'));

  async function ask() {
    askedAt = Date.now();
    try {
      people = (await crew().list()).people.filter(p => !p.off);
      trouble = '';
    } catch (error) {
      askedAt = 0;
      trouble = why(error);
    }
    fill();
  }
  function fill() {
    const sync = App.syncInfo();
    el.hidden = !sync.supported;
    if (el.hidden) return;
    const on = sync.configured && sync.status !== 'signin';
    const said = on ? trouble || sync.crewNote : '';
    note.textContent = said || 'Each on their own phone';
    note.toggleAttribute('data-bad', !!said);
    if (!on) {
      people = null;
      askedAt = 0;
      rows.replaceChildren(row('Turn on Devices and sync first', 'Their phones get the day’s jobs through it', '', () => root.LRFBackupUI.openSync(), { hook: 'crew-sync' }));
      return;
    }
    rows.replaceChildren(...(people && people.length ? [row(owner() || 'You', 'Only you move jobs and crops', owner() ? 'You' : 'Add your name', nameSheet, { hook: 'crew-owner' })] : []),
      ...(people || []).map(p => row(p.name, MAY[p.kind] || MAY.jobs, seenWords(p), () => personSheet(p), { hook: 'crew-person' })),
      ...(people ? [row('Add someone', null, '', addSheet, { hook: 'crew-new' })] : []));
  }
  function draw() {
    fill();
    if (!el.hidden && Date.now() - askedAt > FRESH && App.syncInfo().configured && App.syncInfo().status !== 'signin') ask();
  }

  // ── its windows ──
  function show(title, under, body) {
    const box = P.sheet(title, { note: under ? h('small', under) : null, hook: 'crew-sheet', close: () => box.close() }, body);
    box.classList.add('np-crew-sheet');
    box.addEventListener('close', () => box.remove(), { once: true });
    document.body.append(box);
    box.showModal();
    return box;
  }
  const field = (words, input) => h('label.np-crew-field', h('b', words), input);
  const nameInput = (value, dataset) => h('input.np-input', { type: 'text', maxLength: LONGEST, autocomplete: 'off', value, dataset });
  /** A press that waits for the service: its key rests meanwhile, and what went wrong is said beside it. */
  async function waits(key, said, run) {
    key.disabled = true;
    said.textContent = '';
    try {
      await run();
    } catch (error) {
      said.textContent = why(error);
    }
    key.disabled = false;
  }
  const problem = () => h('p.np-crew-bad', { role: 'alert' });

  function nameSheet() {
    const input = nameInput(owner(), { hook: 'crew-owner-name' });
    const go = P.key('Save', () => {
      App.setCrewOwner(clean(input.value));
      box.close();
      draw();
    }, { look: 'go', big: true, hook: 'crew-owner-save' });
    const box = show('Your name', 'As your crew reads it on their phones', [input, go]);
    input.setAttribute('aria-label', 'Your name');
    input.focus();
  }

  const MAY = { jobs: 'Jobs', walk: 'Jobs and the walk' };
  const sees = kind => (kind === 'walk' ? 'Sees today’s jobs, what to pick and the Map. Walks the houses, and the week’s move waits for you.' : 'Sees today’s jobs, what to pick and the Map.');
  /** What somebody may do, as a choice, with what it means under it. Only a farm whose houses are walked has one to make. */
  function mayPick(kind, choose) {
    const pick = h('div');
    const words = h('p.np-crew-ink');
    const draw = now => {
      words.textContent = sees(now);
      pick.replaceChildren(P.segment('What they can do', Object.entries(MAY), now, async next => {
        if (next === now) return;
        draw(next);
        if (await choose(next) === false) draw(now);
      }));
    };
    draw(kind);
    return App.feature('water') || kind === 'walk' ? [pick, words] : [words];
  }

  function addSheet() {
    let kind = 'jobs';
    const name = nameInput('', { hook: 'crew-name' });
    const mine = nameInput('', { hook: 'crew-owner-name' });
    const said = problem();
    const last = h('p');
    const ready = () => {
      go.disabled = !clean(name.value) || (!owner() && !clean(mine.value));
      last.textContent = `Send it only to ${clean(name.value) || 'them'}. It works until you take them off.`;
    };
    const go = P.key(P.onPhone() ? 'Text the link' : 'Copy the link', () => waits(go, said, async () => {
      const who = clean(name.value);
      if (!owner()) App.setCrewOwner(clean(mine.value));
      const got = await crew().letIn(who, kind);
      ask();
      box.close();
      linkSheet(who, got);
    }), { look: 'go', big: true, shut: true, hook: 'crew-let-in' });
    name.addEventListener('input', ready);
    mine.addEventListener('input', ready);
    ready();
    const box = show('Add someone', null, [field('Name', name), owner() ? null : field('Your name, as they’ll read it', mine),
      mayPick(kind, next => (kind = next)), h('p', 'Never sees prices, revenue, orders or your own notes. Never moves a job, a crop or a house’s climate.'), said, go, last]);
    name.focus();
  }

  // ── the link ──
  function linkFor({ id, key }) {
    const { origin, pathname } = root.location;
    return root.LRFCrewPhone.link(`${origin}${pathname}`, { url: App.syncInfo().url, id, key, farm: (App.state.plan.settings || {}).farm || '' });
  }
  /** Sent as the device sends things: a phone's own sheet of ways, else its messages; a computer copies it. True once it has gone or been copied. */
  async function send(name, link) {
    const { navigator } = root;
    const words = `${name}, here are the farm’s jobs on your phone:`;
    if (P.onPhone() && navigator.share) {
      try {
        await navigator.share({ text: words, url: link });
        return true;
      } catch (error) {
        return error.name === 'AbortError' ? null : false;
      }
    }
    if (P.onPhone()) {
      root.location.href = `sms:?&body=${encodeURIComponent(`${words} ${link}`)}`;
      return true;
    }
    try {
      await navigator.clipboard.writeText(link);
      toast(`${name}’s link is copied. Send it to ${name} in a text or an email.`);
      return true;
    } catch (_) {
      return false;
    }
  }
  /** The link stands here until the window is closed, since the browser may refuse to send or copy it so long after the press that asked for it. */
  function linkSheet(name, got) {
    const link = linkFor(got);
    const text = h('input.np-input', { type: 'text', readOnly: true, value: link, 'aria-label': `${name}’s link`, dataset: { hook: 'crew-link' }, onfocus: () => text.select() });
    const said = problem();
    const press = async () => {
      const gone = await send(name, link);
      said.textContent = gone === false ? 'Press the link above, and copy it from there.' : '';
    };
    show(`${name}’s link`, 'It is shown only this once', [text, P.key(P.onPhone() ? 'Text the link' : 'Copy the link', press, { look: 'go', big: true, hook: 'crew-send' }), said, h('p', `Send it only to ${name}: whoever opens it sees the farm’s jobs. It works until you take ${name} off.`)]);
    if (!P.onPhone()) press();
  }

  function personSheet(p) {
    const said = problem();
    async function change(kind) {
      said.textContent = '';
      try {
        await crew().change(p.id, { kind });
      } catch (error) {
        said.textContent = why(error);
        return false;
      }
      ask();
      return true;
    }
    const fresh = P.key('Send a new link', () => waits(fresh, said, async () => {
      const got = await crew().newKey(p.id);
      box.close();
      linkSheet(p.name, got);
    }), { hook: 'crew-new-link' });
    const off = P.key(UI.own(p.name, 'Take ', ' off'), () => waits(off, said, async () => {
      await crew().takeOff(p.id);
      box.close();
      toast(`${p.name} is off the crew`);
      await ask();
    }), { look: 'warn', hook: 'crew-take-off' });
    const box = show(p.name, p.seen ? `Last on ${seenWords(p).replace('Today', 'today')}` : 'The link is not opened yet', [mayPick(p.kind, change),
      h('p', 'Never sees prices, revenue, orders or your own notes. Never moves a job, a crop or a house’s climate.'), said, h('div.np-two', fresh, off),
      h('p', `A new link ends the old one. Taken off, ${p.name}’s phone is shut out at once, and what ${p.name} did stays.`)]);
  }

  root.LRFCrewFarm = { el, draw };
})(window);
