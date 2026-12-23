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
  const MONTHS = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  const MON_MAP = {
    jan: 'January',
    feb: 'February',
    mar: 'March',
    apr: 'April',
    may: 'May',
    jun: 'June',
    jul: 'July',
    aug: 'August',
    sep: 'September',
    sept: 'September',
    oct: 'October',
    nov: 'November',
    dec: 'December',
  };
  const singularUnit = n => Number(n) === 1;
  function formatSpeech(text) {
    let s = String(text ?? '').trim();
    if (!s) return '';
    const planYear = typeof LRFApp === 'object' && LRFApp?.planYear ? LRFApp.planYear() : null;
    s = s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, y, mo, da) => {
      const mi = Number(mo) - 1;
      const d = Number(da);
      if (mi < 0 || mi > 11 || d < 1 || d > 31) return m;
      return `${MONTHS[mi]} ${d}${planYear && Number(y) !== planYear ? ', ' + y : ''}`;
    });
    s = s.replace(/\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.?\s+(\d{1,2})\b/g, (m, mon, da) => {
      const full = MON_MAP[mon.toLowerCase()];
      return full ? `${full} ${Number(da)}` : m;
    });
    s = s.replace(/\brow-ft\b/gi, 'row feet');
    s = s.replace(/\b(\d+(?:\.\d+)?)\s*lbs?\b/gi, (_, n) => `${n} ${singularUnit(n) ? 'pound' : 'pounds'}`);
    s = s.replace(/\b(\d+(?:\.\d+)?)\s*ft\b/gi, (_, n) => `${n} ${singularUnit(n) ? 'foot' : 'feet'}`);
    s = s.replace(/\b(\d+(?:\.\d+)?)\s*oz\b/gi, (_, n) => `${n} ${singularUnit(n) ? 'ounce' : 'ounces'}`);
    s = s.replace(/\b(\d+(?:\.\d+)?)\s*g\b/g, (_, n) => `${n} ${singularUnit(n) ? 'gram' : 'grams'}`);
    s = s.replace(/\b(\d+(?:\.\d+)?)\s*in\.?(?=\s|$|[.,;:])/gi, (_, n) => `${n} ${singularUnit(n) ? 'inch' : 'inches'}`);
    s = s.replace(/\b(\d+(?:\.\d+)?)\s*°\s*F\b/gi, (_, n) => `${n} degrees`);
    s = s.replace(/\s*→\s*/g, ' to ');
    s = s.replace(/\s*[–—]\s*/g, ' to ');
    s = s.replace(/\s*·\s*/g, ', ');
    s = s.replace(/,\s*,+/g, ', ').replace(/\s+/g, ' ').trim();
    return s;
  }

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
  // can't be reached, in an installed local English voice, chosen explicitly. onDone(true) only when she has said it to its end.
  function speak(text, controlOrOpts) {
    stop();
    const isEl = controlOrOpts && typeof controlOrOpts === 'object' && 'textContent' in controlOrOpts && !('control' in controlOrOpts);
    const opts = isEl ? { control: controlOrOpts } : controlOrOpts || {};
    const spoken = opts.raw ? String(text ?? '').trim() : formatSpeech(text);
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
      hush = window.LRFScoutVoice.say(opts.service, spoken, how => {
        hush = null;
        if (settled) return;
        if (how) done(true);
        else local();
      });
    });
  }
  function page(data, offset) {
    const rows = data.rows.slice(offset, offset + 3);
    const items = rows.map(t => ({ title: t.title, detail: describe(t) }));
    const speech = items
      .map(it => it.title + '. ' + it.detail.replace(/ · /g, ', ').replace(/row-ft/g, 'row feet') + '.')
      .join(' ');
    return { items, speech, more: data.rows.length > offset + 3 };
  }
  return { request, read, page, speak, stop, prepare, formatSpeech, currentToken, setControl };
})();
