/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Read one planned bed at a time. A walk stays in the open card, on one garden.
   The Map's selected bed or planting can supply the starting point. */
(function (root) {
  'use strict';
  const numbers = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
  const normal = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function resolve(text, eng, anchor, date) {
    const said = normal(text).replace(/^(?:hey )?scout /, '').replace(/^(?:please )?(?:show me |take me to |go to )?/, '').replace(/ please$/, '');
    const q = said.replace(/^what(?:(?: s| is| are| do i have| have i got)? (?:growing |planted )?(?:in|on)| s| is) (?:the )?(?=.*\bbed )/, '');
    const step = /^(?:the )?(next|previous|prior) bed$/.exec(q);
    const same = /^(?:repeat|say that again|this bed|what(?: s| is) (?:growing )?(?:in|on) (?:this bed|here))$/.test(q);
    const start = /^(?:start (?:a |my |the )?(?:farm )?walk|walk)(?: (?:at |in |through |the )*(.+))?$/.exec(q);
    const address = /^(.*?)\bbed (?:number )?([a-z0-9]+)(?: in (?:the )?(.+))?$/;
    const named = address.exec(q);
    if (!start && /^(?:bed (?:map|layout|openings)|(?:farm|garden) bed map)$/.test(q)) return null;
    if (!step && !same && !start && !named) return null;
    const active = eng.plan.beds.filter(b => b.active !== false && eng.isSoilBed(b) && eng.gardenOf(b) && eng.gardenOf(b).active !== false);
    const garden = b => eng.gardenOf(b).name;
    const ordered = id => active.filter(b => b.gardenId === id).sort((a, b) =>
      String(a.bed).localeCompare(String(b.bed), undefined, { numeric: true }));
    const prompt = 'Name a garden and bed, such as North Field bed one.';
    let bed = active.find(b => b.id === anchor);
    if (step || same) {
      if (!bed) return { message: prompt };
      if (step) {
        const list = ordered(bed.gardenId);
        const next = step[1] === 'next';
        const target = list[list.indexOf(bed) + (next ? 1 : -1)];
        if (!target) return { message: garden(bed) + ' bed ' + bed.bed + ' is the ' + (next ? 'last' : 'first') + ' bed.' };
        bed = target;
      }
    } else {
      const place = start ? start[1] : q;
      if (!place) return { message: prompt };
      const parts = start ? address.exec(place) : named;
      if (parts) {
        if (parts[1] && parts[3]) return { message: prompt };
        const name = (parts[1] || parts[3] || '').trim();
        const number = numbers.indexOf(parts[2]);
        const hits = active.filter(b => (!name || normal(garden(b)) === name) &&
          [parts[2], ...(number < 0 ? [] : [String(number)])].includes(normal(b.bed)));
        // Only a question about what a bed holds is told that the bed is not there. Any other words are left to the rest of Scout.
        if (hits.length !== 1 && q === said) return { message: prompt };
        if (hits.length !== 1) {
          const mine = name ? active.filter(b => normal(garden(b)) === name) : [];
          if (!name) return hits.length ? { message: 'Which garden is bed ' + hits[0].bed + ' in?', gardens: hits.slice(0, 8).map(garden), bed: hits[0].bed } : { message: prompt };
          if (mine.length) return { gap: true, message: garden(mine[0]) + ' has ' + mine.length + (mine.length === 1 ? ' bed' : ' beds') + ' in the plan, and no bed ' + parts[2] + '.' };
          return { gap: true, message: 'No garden in the plan is called “' + name + '”.' };
        }
        bed = hits[0];
      } else {
        const matches = [...new Set(active.filter(b => normal(garden(b)) === place).map(b => b.gardenId))];
        if (matches.length !== 1) return { message: prompt };
        bed = ordered(matches[0])[0];
      }
    }
    const status = eng.bedStatus(bed, date);
    const names = [...new Set(status.crops.map(r => r.c.name))];
    const what = names.length ? names.join(', ') : status.resting ? 'Turning over' : 'No crop planned';
    const when = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const day = d => d && d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const lines = status.crops.map(r => [eng.variety(r.planting.varietyId)?.name, r.c.name, r.plants ? r.plants + ' plants' : '',
      r.first && r.last ? 'pick ' + day(r.first) + ' to ' + day(r.last) : ''].filter(Boolean).join(' · '));
    /** The same as a sentence, on the day it is asked. */
    const say = today => {
      const E = root.LRFEngine, on = d => (E.validDate(d) ? E.d2s(d) : '');
      const crops = status.crops.map(r => (
      { name: root.LRFScoutWords.kind(eng.variety(r.planting.varietyId)?.name, r.c.name), plants: r.plants, first: on(r.first), last: on(r.last) }));
      return root.LRFScoutWords.holds({ garden: garden(bed), name: String(bed.bed), resting: status.resting, crops }, on(date), today);
    };
    return { id: bed.id, name: garden(bed) + ' · Bed ' + bed.bed, detail: when + ' · ' + what, lines, say };
  }

  // Half duplex. The microphone is off while Scout speaks. This path never leaves the computer. Chrome's English speech pack is fetched
  // on the grower's first press of the microphone (Chrome downloads it once); after that, listening stays on this computer.
  const LOCAL = { langs: ['en-US'], processLocally: true };
  /** 'available', 'downloadable' (Chrome can fetch the pack), 'downloading', or 'unavailable'. */
  async function state(Recognition) {
    try {
      if (!Recognition?.available || !('processLocally' in Recognition.prototype)) return 'unavailable';
      const got = await Recognition.available(LOCAL);
      return ['available', 'downloadable', 'downloading'].includes(got) ? got : 'unavailable';
    } catch (_) {
      return 'unavailable';
    }
  }
  /** Ask Chrome for the English speech pack. Chrome allows it only during the grower's own press. True once it is on this computer. */
  async function install(Recognition) {
    try {
      return !!Recognition?.install && (await Recognition.install(LOCAL)) === true && (await state(Recognition)) === 'available';
    } catch (_) {
      return false;
    }
  }
  function listen(Recognition, answer, ended, opts = {}) {
    let stopped = false;
    let mic = null;
    let timer = null;
    const followUp = !!opts.followUp;
    function stop(reason) {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      const active = mic;
      mic = null;
      if (active) active.abort?.();
      ended(reason);
    }
    function hear() {
      if (stopped) return;
      clearTimeout(timer);
      timer = setTimeout(() => stop(followUp ? '' : 'Listening stopped.'), followUp ? 8000 : 30000);
      try {
        mic = new Recognition();
        mic.processLocally = true;
        mic.lang = 'en-US';
        mic.continuous = false;
        mic.interimResults = false;
        let command = '';
        mic.onresult = e => {
          const result = e.results[e.resultIndex];
          if (result?.isFinal) command = result[0].transcript.trim();
        };
        mic.onerror = () => stop(followUp ? '' : 'Listening stopped. Type or use keyboard dictation.');
        mic.onend = () => {
          mic = null;
          if (stopped) return;
          if (!command) return stop(followUp ? '' : 'Listening stopped.');
          if (/^(?:scout )?(?:stop|stop listening|end walk)$/.test(normal(command))) return stop('Listening stopped.');
          stopped = true;
          clearTimeout(timer);
          ended();
          answer(command);
        };
        mic.start();
      } catch (_) {
        stop(followUp ? '' : 'Use keyboard dictation instead.');
      }
    }
    queueMicrotask(hear);
    return stop;
  }

  // A device with no speech of its own (an iPhone, most Android phones): one short clip, held here until js/riverbar.js sends it.
  const CLIPS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
  const canRecord = () => !!(root.MediaRecorder && root.navigator?.mediaDevices?.getUserMedia);
  /** Records until ~1 s of quiet after speech, finish(), or 20 seconds, then gives the clip to took().
   *  Returns stop, which throws the clip away; stop.finish keeps it.
   *  began() when the microphone is really on. ended(reason) once either way, with a reason only when something went wrong. */
  function record(began, took, ended, opts = {}) {
    let over = false;
    let stream = null;
    let recorder = null;
    let timer = null;
    let meterTimer = null;
    let audioCtx = null;
    let cut = false;
    const followUp = !!opts.followUp;
    const silenceMs = Number(opts.silenceMs) > 0 ? Number(opts.silenceMs) : 1000;
    const initialSilenceMs = Number(opts.initialSilenceMs) > 0 ? Number(opts.initialSilenceMs) : 4500;
    const parts = [];
    function clearMeter() {
      if (meterTimer) {
        clearInterval(meterTimer);
        meterTimer = null;
      }
      if (audioCtx) {
        const ctx = audioCtx;
        audioCtx = null;
        try {
          ctx.close?.()?.catch?.(() => {});
        } catch (_) {
          // ignore close error
        }
      }
    }
    function end(reason) {
      over = true;
      clearTimeout(timer);
      clearMeter();
      stream?.getTracks().forEach(t => t.stop());   // the phone's own recording light goes off before speech plays
      ended(reason);
    }
    function stop(reason) {
      if (over) return;
      end(reason);
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    }
    stop.finish = () => {
      if (over) return;
      if (recorder?.state === 'recording') recorder.stop();
      else if (!recorder) stop();   // pressed again before the microphone was on
    };
    function watchSilence(got) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      try {
        const ctx = new AC();
        audioCtx = ctx;
        const src = ctx.createMediaStreamSource(got);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.fftSize);
        let heardSpeech = false;
        let quietSince = 0;
        const nowMs = () => (root.performance?.now ? root.performance.now() : Date.now());
        const startedAt = nowMs();
        meterTimer = setInterval(() => {
          if (over) return clearMeter();
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / buf.length);
          const now = nowMs();
          if (rms >= 0.02) {
            heardSpeech = true;
            quietSince = 0;
          } else if (heardSpeech && rms < 0.012) {
            if (!quietSince) quietSince = now;
            else if (now - quietSince >= silenceMs) stop.finish();
          } else if (followUp && !heardSpeech && now - startedAt >= initialSilenceMs) {
            stop('');
          }
        }, 100);
      } catch (_) {
        clearMeter();
      }
    }
    (async () => {
      try {
        const got = await root.navigator.mediaDevices.getUserMedia({ audio: true });
        if (over) return got.getTracks().forEach(t => t.stop());
        stream = got;
        const type = CLIPS.find(t => root.MediaRecorder.isTypeSupported?.(t));
        recorder = new root.MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 });
        recorder.ondataavailable = e => {
          if (e.data?.size) parts.push(e.data);
        };
        recorder.onerror = () => stop(followUp ? '' : 'Recording stopped. Type your request, or press the microphone to try again.');
        recorder.onstop = () => {
          if (over) return;
          end();
          took(new Blob(parts, { type: recorder.mimeType || type || 'audio/mp4' }), cut);
        };
        recorder.start();
        watchSilence(got);
        timer = setTimeout(() => {
          cut = true;
          stop.finish();
        }, 20000);
        began();
      } catch (e) {
        stop(
          followUp
            ? ''
            : e?.name === 'NotAllowedError'
              ? 'The microphone is blocked for this page. Allow it in the browser’s settings, or type your request.'
              : 'No microphone could be used. Type your request.'
        );
      }
    })();
    return stop;
  }
  const UNITS = /^(?:weeks?|days?|months?|years?|hours?|ft|feet|in|inch(?:es)?|lb|lbs|pounds?|oz|seeds?|grams?|g|plants?|trays?|heads?|bunch(?:es)?|stems?|boxes?|cases?|degrees?|f|c)\b/;
  /** Resolve a bed named on its own ("and Front Field South 5?", "and bed 5?", "next bed")
   *  or embedded inside a question ("When is Front Field South 5 ready?").
   *  Returns { bed, only, rest } or { gap: true, message, only } or null. */
  function spot(text, eng, anchor) {
    if (!eng || !eng.plan) return null;
    const raw = normal(text)
      .replace(/^(?:hey )?scout /, '')
      .replace(/^please /, '')
      .replace(/ please$/, '');
    if (!raw) return null;
    const active = eng.plan.beds.filter(b => b.active !== false && eng.gardenOf(b) && eng.gardenOf(b).active !== false);
    if (!active.length) return null;
    const garden = b => eng.gardenOf(b).name;
    const ordered = id => active
      .filter(b => b.gardenId === id)
      .sort((a, b) => String(a.bed).localeCompare(String(b.bed), undefined, { numeric: true }));
    const numOf = tok => {
      const i = numbers.indexOf(tok);
      return i >= 0 ? String(i) : tok;
    };
    const matchBed = (beds, tok) => {
      const want = [tok, numOf(tok)];
      return beds.find(b => want.includes(normal(b.bed)));
    };
    const anchorBed = anchor ? active.find(b => b.id === anchor) : null;

    // 1. "next bed" / "and the next bed" / "previous bed"
    const step = /^(?:(?:and|what about|how about) )?(?:the )?(next|previous|prior) bed$/.exec(raw);
    if (step) {
      if (!anchorBed) return null;
      const list = ordered(anchorBed.gardenId);
      const next = step[1] === 'next';
      const target = list[list.indexOf(anchorBed) + (next ? 1 : -1)];
      if (!target) {
        return {
          gap: true,
          only: true,
          message: garden(anchorBed) + ' bed ' + anchorBed.bed + ' is the ' + (next ? 'last' : 'first') + ' bed.',
        };
      }
      return { bed: target, only: true, rest: '' };
    }

    // Active gardens indexed by normalized name (longest first so "Front Field South" beats "Front Field").
    const gardens = [];
    const seenG = new Set();
    for (const b of active) {
      if (seenG.has(b.gardenId)) continue;
      seenG.add(b.gardenId);
      const g = eng.gardenOf(b);
      const gNorm = normal(g.name);
      gardens.push({ g, norm: gNorm, beds: ordered(g.id) });
    }
    gardens.sort((a, b) => b.norm.length - a.norm.length);

    // 2. Place-only utterance: "[and|what about|how about] [the] <garden> [bed [number]] <id>"
    //    or (with anchor and a follow-up connector) "[and|what about|how about] [bed [number]] <id>"
    const follow = /^(and|what about|how about) (?:the )?(.+)$/.exec(raw);
    const body = follow ? follow[2].trim() : raw;
    for (const entry of gardens) {
      const esc = entry.norm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const m = new RegExp('^' + esc + ' (?:bed (?:number )?)?([a-z0-9]+)$').exec(body) ||
        new RegExp('^(?:bed (?:number )?)?([a-z0-9]+) in (?:the )?' + esc + '$').exec(body);
      if (m) {
        const hit = matchBed(entry.beds, m[1]);
        if (hit) return { bed: hit, only: true, rest: '' };
        return {
          gap: true,
          only: true,
          message: entry.g.name + ' has ' + entry.beds.length + (entry.beds.length === 1 ? ' bed' : ' beds') + ' in the plan, and no bed ' + m[1] + '.',
        };
      }
    }
    if (follow && anchorBed) {
      const m = /^(?:bed (?:number )?)?([a-z0-9]+)$/.exec(body);
      if (m && (/^\d+$/.test(m[1]) || numbers.includes(m[1]))) {
        const mine = ordered(anchorBed.gardenId);
        const hit = matchBed(mine, m[1]);
        if (hit) return { bed: hit, only: true, rest: '' };
        return {
          gap: true,
          only: true,
          message: garden(anchorBed) + ' has ' + mine.length + (mine.length === 1 ? ' bed' : ' beds') + ' in the plan, and no bed ' + m[1] + '.',
        };
      }
    }

    // 3. Bed mentioned inside a question: e.g. "When is Front Field South 5 ready?", "How many tomato plants in House A bed 2?"
    for (const entry of gardens) {
      const esc = entry.norm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp('(?:^| )(?:(?:in|on|for|at|from|of) )?(?:the )?' + esc + ' (bed (?:number )?)?([a-z0-9]+)(?= |$)');
      const m = re.exec(raw);
      if (!m) continue;
      const after = raw.slice(m.index + m[0].length).trim();
      if (!m[1] && UNITS.test(after)) continue;
      const hit = matchBed(entry.beds, m[2]);
      if (hit) {
        const rest = (raw.slice(0, m.index) + ' ' + raw.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
        return { bed: hit, only: false, rest };
      }
    }
    return null;
  }

  const api = { resolve, spot, state, install, listen, canRecord, record };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFRiverWalk = api;
})(typeof window === 'undefined' ? globalThis : window);
