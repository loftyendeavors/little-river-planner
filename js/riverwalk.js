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
    return { id: bed.id, name: garden(bed) + ' · Bed ' + bed.bed, detail: when + ' · ' + what, lines };
  }

  // Half duplex. The microphone is off while Scout speaks. No cloud fallback. Chrome's English speech pack is fetched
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
  function listen(Recognition, answer, ended) {
    let stopped = false;
    let mic = null;
    let speech = null;
    let timer = null;
    function stop(reason) {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      if (mic) mic.abort();
      if (speech) root.speechSynthesis.cancel();
      ended(reason);
    }
    function read(line) {
      if (stopped) return;
      const synth = root.speechSynthesis;
      const voice = synth?.getVoices().find(v => v.localService && /^en[-_]/i.test(v.lang));
      if (!voice || !line || synth.speaking) return hear();
      speech = new root.SpeechSynthesisUtterance(line);
      speech.voice = voice;
      speech.onend = () => {
        speech = null;
        hear();
      };
      speech.onerror = () => stop('Voice stopped. Use keyboard dictation.');
      synth.speak(speech);
    }
    function hear() {
      if (stopped) return;
      clearTimeout(timer);
      timer = setTimeout(() => stop('Listening stopped.'), 30000);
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
        mic.onerror = () => stop('Listening stopped. Type or use keyboard dictation.');
        mic.onend = () => {
          mic = null;
          if (stopped) return;
          if (!command || /^(?:scout )?(?:stop|stop listening|end walk|cancel)$/.test(normal(command))) return stop('Listening stopped.');
          read(answer(command));
        };
        mic.start();
      } catch (_) {
        stop('Use keyboard dictation instead.');
      }
    }
    queueMicrotask(hear);
    return stop;
  }
  const api = { resolve, state, install, listen };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFRiverWalk = api;
})(typeof window === 'undefined' ? globalThis : window);
