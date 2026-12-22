/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Scout reads the same dated job groups as Tasks. No cloud requests or plan edits. */
window.LRFScoutDay = (() => {
  'use strict';
  const E = LRFEngine;
  function request(words) {
    const q = words
      .toLowerCase()
      .replace(/[’']/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .replace(/^(?:hey )?scout /, '')
      .replace(/^please /, '')
      .replace(/ please$/, '');
    const core = q
      .replace(/\b(?:today|todays|tomorrow|tomorrows|nursery|field)\b/g, '')
      .replace(/ +/g, ' ')
      .trim();
    if (
      !/^(?:(?:give me |read |read me |play |start )?(?:my |a |the )?(?:(?:daily|morning|evening|day) )?(?:check ?in|briefing|brief|rundown|overview|summary)|(?:read|list|read out|tell me) (?:my |the )?(?:tasks?|task list|jobs)|(?:describe|talk me through) (?:my |the )?day|whats (?:left|due|next|to do|on my plate|on for)|what (?:tasks|jobs) (?:are due|are there|do (?:i|we) have)|what do (?:i|we) (?:have|need) to do|what does (?:my |the )?day look like|what does look like|whats my day like|whats on my list|good morning|what should i do first)$/.test(
        core
      )
    )
      return null;
    const tomorrow = /\btomorrows?\b/.test(q);
    if ((tomorrow && /\btodays?\b/.test(q)) || (/\bfield\b/.test(q) && /\bnursery\b/.test(q))) return null;
    return {
      when: tomorrow ? 'tomorrow' : 'today',
      scope: q.match(/\b(field|nursery)\b/)?.[0] || 'all',
      list: /\b(?:tasks?|jobs)\b/.test(q),
    };
  }
  const jobs = n => n + (n === 1 ? ' job' : ' jobs');
  const titles = rows => {
    const set = [...new Set(rows.map(t => t.title))];
    return set.slice(0, 3).join(', ') + (set.length > 3 ? ' and more' : '');
  };
  function describe(t) {
    const line = t.line;
    const places =
      t.half === 'field'
        ? [...new Set(line.members.filter(m => LRFApp.shows().planting(m.p)).map(m => m.r.g.name + ' ' + m.r.b.bed))]
        : [];
    return [
      line.variety?.name,
      t.state === 'part' ? 'Partly recorded' : LRFSowView.handling(line),
      places.slice(0, 2).join(', '),
      places.length > 2 ? 'More in Tasks' : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  function read({ when, scope }) {
    const now = LRFApp.today();
    const day = when === 'today' ? now : E.d2s(E.addDays(E.s2d(now), 1));
    const date = E.s2d(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    const included = LRFSowView.tasks().filter(t => scope === 'all' || t.half === scope);
    const open = included.filter(t => t.state === 'open' || t.state === 'part');
    const rows = open.filter(t => t.due === day);
    const late = when === 'today' ? open.filter(t => !t.before && t.due < now).length : 0;
    const done = included.filter(t => t.due === day && t.state === 'done').length;
    const groups = ['nursery', 'field'].map(id => ({ id, rows: rows.filter(t => t.half === id) })).filter(g => g.rows.length);
    const label = scope === 'all' ? 'Tasks' : scope === 'field' ? 'Field' : 'Nursery';
    const heading = label + ' · ' + date;
    const overview = groups
      .map(g => g.rows.length + (g.id === 'field' ? ' in the field. ' : ' in the nursery. ') + titles(g.rows) + '.')
      .join(' ');
    const count = rows.length ? jobs(rows.length) + ' left' : 'No open jobs';
    const intro = date + '. ' + (scope === 'all' ? '' : label + '. ') + count + ' for ' + when + '.';
    const summary = [intro, overview, late ? 'Earlier work is listed separately.' : ''].filter(Boolean).join(' ');
    return { day, date, heading, rows, late, done, summary, groups, count };
  }
  let halt;
  function stop() {
    halt?.();
  }
  // Select an installed voice explicitly. Browser defaults may be remote.
  function speak(text, control) {
    stop();
    const synth = window.speechSynthesis;
    const idle = control.textContent;
    let utter;
    const finish = () => {
      if (halt !== cancel) return;
      halt = null;
      control.textContent = idle;
    };
    const cancel = () => {
      finish();
      if (utter) synth.cancel();
    };
    const unavailable = () => {
      if (halt !== cancel) return;
      finish();
      control.textContent = 'Retry local voice';
    };
    halt = cancel;
    try {
      const voices = synth?.getVoices().filter(v => v.localService && /^en(?:[-_]|$)/i.test(v.lang)) || [];
      const voice = voices.find(v => v.default) || voices[0];
      if (!voice || synth.speaking || synth.pending) return unavailable();
      utter = new SpeechSynthesisUtterance(text);
      utter.voice = voice;
      utter.lang = voice.lang;
      utter.onend = finish;
      utter.onerror = unavailable;
      control.textContent = 'Stop';
      synth.speak(utter);
    } catch (_) {
      unavailable();
    }
  }
  function page(data, offset) {
    const rows = data.rows.slice(offset, offset + 3);
    const items = rows.map(t => ({ title: t.title, detail: describe(t) }));
    const speech = items
      .map(it => it.title + '. ' + it.detail.replace(/ · /g, ', ').replace(/row-ft/g, 'row feet') + '.')
      .join(' ');
    return { items, speech, more: data.rows.length > offset + 3 };
  }
  return { request, read, page, speak, stop };
})();
