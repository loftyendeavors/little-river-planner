/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What the crew left for the grower to answer (#482), over the grower's own list on Today: a job somebody can't do, and a record of theirs the
 * plan could not take. js/crewtake.js says what still waits; a job that is done, skipped or put off no longer does.
 *
 *   LRFCrewNews.card()    the card, null while nothing waits
 *   LRFCrewNews.told(t)   on a job's card: who can't do it and why, null where nobody said so
 */
(function (root) {
  'use strict';
  const App = root.LRFApp;
  const P = root.LRFParts;
  const E = root.LRFEngine;
  const UI = root.LRFUI;
  const { h, num, toast } = UI;
  const low = words => words.charAt(0).toLowerCase() + words.slice(1);
  const bare = words => words.replace(/\.$/, '');   // a time or a comma follows it
  const cap = words => words.charAt(0).toUpperCase() + words.slice(1);
  const face = name => h('span.np-crew-face', { 'aria-hidden': 'true' }, name.charAt(0).toUpperCase());

  const isOpen = t => t.state === 'open' || t.state === 'part';
  const holds = (x, t) => t.items().some(i => (x.items || []).some(y => y.id === i.id && y.kind === i.kind));
  const jobOf = x => root.LRFSowView.tasks().find(t => isOpen(t) && holds(x, t)) || null;
  /** What was typed, else the reason pressed. A record that did not go in says first what it was: its pounds would otherwise be lost to the grower. */
  function whyOf(x) {
    const picked = (x.picks || []).filter(p => p.marketable).map(p => `${num(p.marketable, 3)} ${p.unit}`).join(', ');
    return cap(bare([picked, x.more || x.why].filter(Boolean).join('. ')));
  }
  function titleOf(x) {
    const who = x.who || 'Somebody';
    if (x.kind === 'cant') return `${who} can’t ${low(x.name || 'do a job')}`;
    const what = x.what === 'pick' ? `picking of ${low(x.name || 'a crop')}` : x.what === 'undo' ? `undo of ${low(x.name || 'a job')}` : x.name ? `“${x.name}”` : 'record';
    return `${who}’s ${what} is not in your plan`;
  }
  function row(x) {
    const t = x.kind === 'cant' && !x.task ? jobOf(x) : null;
    const seen = () => {
      if (App.answerCrew(x.id, `${titleOf(x)}: seen to`)) toast('Seen to', { label: 'Undo', run: App.undo });
    };
    const when = x.day === App.today() ? root.LRFCrewToday.clock(x.at) : UI.day(E.s2d(x.day));
    return h('div.np-crew-line', { dataset: { hook: 'crew-news-line' } }, face(x.who || 'S'), h('p', h('b', titleOf(x)), h('small', `${whyOf(x)}, ${when}`)),
      t ? P.key('See it', () => root.LRFSowView.openTask(t.key), { look: 'pale', label: `See it: ${titleOf(x)}`, hook: 'crew-see' }) : P.key('Seen to', seen, { look: 'pale', label: `Seen to: ${titleOf(x)}`, hook: 'crew-seen-to' }));
  }
  function card() {
    const waits = App.crew ? [] : App.crewOpen();
    return waits.length ? h('section.np-card.np-crew-news', { 'aria-label': 'From the crew', dataset: { hook: 'crew-news' } }, waits.map(row)) : null;
  }
  function told(t) {
    const x = App.crewOpen().filter(y => y.kind === 'cant' && holds(y, t)).pop();
    return x ? h('p.np-crew-told', { dataset: { hook: 'crew-told' } }, face(x.who || 'S'), h('span', h('b', `${x.who} can’t do it`), h('small', `${whyOf(x)}, ${root.LRFCrewToday.clock(x.at)}`))) : null;
  }

  root.LRFCrewNews = { card, told };
})(window);
