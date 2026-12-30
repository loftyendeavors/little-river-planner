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
  const Say = LRFScoutWords;
  const jobs = n => n + (n === 1 ? ' job' : ' jobs');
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
    const included = LRFSowView.standing().filter(t => scope === 'all' || t.half === scope);
    const open = included.filter(t => t.state === 'open' || t.state === 'part');
    const rows = open.filter(t => t.due === day);
    const late = when === 'today' ? open.filter(t => !t.before && t.due < now).length : 0;
    const done = included.filter(t => t.due === day && t.state === 'done').length;
    const groups = ['nursery', 'field'].map(id => ({ id, rows: rows.filter(t => t.half === id) })).filter(g => g.rows.length);
    const label = scope === 'all' ? 'Tasks' : scope === 'field' ? 'Field' : LRFApp.nurseryWord('Nursery');
    const heading = label + ' · ' + date;
    const count = rows.length ? jobs(rows.length) + ' left' : 'No open jobs';
    const summary = LRFApp.nurseryWord(Say.day({ when, scope, late, done, halves: groups.map(g => ({ field: g.id === 'field', titles: g.rows.map(t => t.title) })) }));
    return { day, date, heading, rows, late, done, summary, groups, count };
  }
  const formatSpeech = text => Say.clean(text, typeof LRFApp === 'object' && LRFApp?.planYear ? LRFApp.planYear() : null);

  let halt = null;
  let activeToken = null;
  let activeControl = null;
  let activeIdle = 'Listen';
  let unlocked = false;

  function stop() {
    halt?.();
  }
  function currentToken() {
    return activeToken;
  }
  function setControl(token, control) {
    if (activeToken && token === activeToken) {
      activeControl = control || null;
      if (activeControl) activeControl.textContent = 'Stop';
    }
  }
  function prepare() {
    window.LRFScoutVoice?.wake();
    const synth = window.speechSynthesis;
    if (!synth) return;
    try {
      synth.getVoices?.();
      const ua = navigator.userAgent || '';
      const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Android/i.test(ua);
      if (isSafari && !unlocked && !synth.speaking && !synth.pending && typeof window.SpeechSynthesisUtterance === 'function') {
        unlocked = true;
        const u = new window.SpeechSynthesisUtterance('');
        u.volume = 0;
        synth.speak(u);
      }
    } catch (_) {
      // ignore preparation errors on restricted browsers
    }
  }
  function localVoice(synth) {
    const voices = (synth?.getVoices?.() || []).filter(v => v.localService && /^en(?:[-_]|$)/i.test(v.lang));
    return voices.find(v => v.default) || voices[0] || null;
  }
  // One speech path for Scout (#1210, #1216, #1217). With opts.service she speaks in her own voice, made there; without it, or when that
  // can't be reached, in an installed local English voice, chosen explicitly. With opts.onMiss the device's
  // voice never stands in for the one asked for, and that it couldn't be had is told instead. onDone(true) only when she has said it to its end.
  function speak(text, controlOrOpts) {
    stop();
    const isEl = controlOrOpts && typeof controlOrOpts === 'object' && 'textContent' in controlOrOpts && !('control' in controlOrOpts);
    const opts = isEl ? { control: controlOrOpts } : controlOrOpts || {};
    // several sentences as one reply: { own } is one with something of the grower's in it, and the others are kept once they were made
    const parts = Array.isArray(text) ? text.map(p => ({ text: formatSpeech(p.own ?? p), own: p.own != null })).filter(p => p.text) : null;
    let spoken = parts ? parts.map(p => p.text).join(' ') : opts.raw ? String(text ?? '').trim() : formatSpeech(text);
    const quiet = !!opts.quiet;
    const token = opts.token || null;
    const synth = window.speechSynthesis;
    if (!spoken) {
      opts.onDone?.(false);
      return Promise.resolve(false);
    }
    return new Promise(resolve => {
      let utter = null;
      let hush = null;
      let waitTimer = 0;
      let onVoices = null;
      let settled = false;
      activeControl = opts.control || null;
      activeIdle = activeControl && activeControl.textContent && activeControl.textContent !== 'Stop'
        ? activeControl.textContent
        : 'Listen';
      activeToken = token;

      const clearWait = () => {
        if (waitTimer) {
          clearTimeout(waitTimer);
          waitTimer = 0;
        }
        if (onVoices && synth?.removeEventListener) {
          synth.removeEventListener('voiceschanged', onVoices);
          onVoices = null;
        }
      };
      const done = (ok, label) => {
        if (settled) return;
        settled = true;
        clearWait();
        if (halt === cancel) {
          halt = null;
          activeToken = null;
        }
        if (activeControl) {
          activeControl.textContent = label || activeIdle;
          activeControl = null;
        }
        opts.onDone?.(ok);
        resolve(ok);
      };
      const cancel = () => {
        const hadUtter = !!utter;
        utter = null;
        done(false);
        hush?.();
        if (hadUtter) {
          try {
            synth?.cancel?.();
          } catch (_) {
            // ignore cancel error
          }
        }
      };
      const unavailable = () => {
        done(false, quiet ? activeIdle : 'No voice on device');
      };
      const begin = () => {
        if (settled || halt !== cancel) return;
        try {
          const voice = localVoice(synth);
          if (!voice || synth.speaking || synth.pending) return unavailable();
          utter = new window.SpeechSynthesisUtterance(spoken);
          utter.voice = voice;
          utter.lang = voice.lang;
          utter.onend = () => {
            utter = null;
            done(true);
          };
          utter.onerror = () => {
            utter = null;
            unavailable();
          };
          if (activeControl) activeControl.textContent = 'Stop';
          opts.onStart?.();
          synth.speak(utter);
        } catch (_) {
          unavailable();
        }
      };

      const local = () => {
        if (!synth || typeof window.SpeechSynthesisUtterance !== 'function') return unavailable();
        let rawVoices = [];
        try {
          rawVoices = synth.getVoices ? synth.getVoices() : [];
        } catch (_) {
          return unavailable();
        }
        if (!rawVoices.length && typeof synth.addEventListener === 'function') {
          onVoices = () => {
            clearWait();
            begin();
          };
          synth.addEventListener('voiceschanged', onVoices);
          waitTimer = setTimeout(() => {
            clearWait();
            begin();
          }, 600);
          return;
        }
        begin();
      };

      halt = cancel;
      if (!opts.service) return local();
      if (activeControl) activeControl.textContent = 'Stop';
      const { say, sayParts } = window.LRFScoutVoice;
      hush = (parts ? sayParts : say)(opts.service, parts || spoken, (how, rest) => {
        hush = null;
        if (settled) return;
        if (parts && rest?.length) spoken = rest.join(' ');
        if (how) done(true);
        else if (opts.onMiss) {
          done(false);
          opts.onMiss();
        } else local();
      });
    });
  }
  /** A job as it is said: what it is on, and the bed, or how many plants, where the job is in the field. */
  function spoken(t) {
    const mine = t.half === 'field' ? t.line.members.filter(m => LRFApp.shows().planting(m.p)) : [];
    const beds = [...new Set(mine.map(m => m.r.g.name + (/^\d/.test(m.r.b.bed) ? ' bed ' : ' ') + m.r.b.bed))], more = beds.length - 4;
    const where = beds.length ? 'in ' + Say.places(beds.slice(0, 4).join(', ') + (more > 0 ? ` and ${more} more` : '')) : '';
    return { title: t.title, it: LRFScoutGuide.about([t]).it, where, plants: /^Plant out/.test(t.title) ? mine.reduce((n, m) => n + (m.r.plants || 0), 0) : 0, part: t.state === 'part' };
  }
  function page(data, offset) {
    const rows = data.rows.slice(offset, offset + 3);
    const items = rows.map(t => ({ title: t.title, detail: describe(t) }));
    const speech = Say.jobs(rows.map(spoken), { from: offset, more: Math.max(0, data.rows.length - offset - 3) });
    return { items, speech, more: data.rows.length > offset + 3 };
  }
  return { request, read, page, speak, stop, prepare, formatSpeech, currentToken, setControl };
})();
