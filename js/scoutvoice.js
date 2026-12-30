/* Scout's own voice, and hearing when the grower has stopped (#1216). The words and the sound go through the farm's sync service
 * (worker/lrf-plan-sync.js, /say and /hear), which keeps neither. Nothing here decides what is said or what is done with what was
 * heard: js/riverbar.js does (#1210). When the service can't be reached both say so, and the page uses the device's own voice and the
 * recording it had before.
 */
(root => {
  'use strict';
  const RATE = 16000;                                  // what the listener takes: 16-bit, one channel
  const LONGEST = 20000, QUIET = 1200, WAIT = 10000, SAMPLE = 17000, JOIN = 3000;    // milliseconds
  const COOLS = 240000;                                // and how long after a reply the voice is still quick
  let ctx = null, used = 0;

  /** Safari lets a page make sound only where a press has started it: call this inside the press on the microphone or on "Listen". */
  function wake() {
    const Ctx = root.AudioContext || root.webkitAudioContext;
    if (!Ctx) return null;
    if (!ctx || ctx.state === 'closed') ctx = new Ctx();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  }
  // On an iPhone: speak through the loudspeaker, also with the ring switch off, and let the microphone have the sound while it listens.
  function session(type) {
    if (root.navigator.audioSession) root.navigator.audioSession.type = type;   // Safari alone has it
  }
  /** A speaker, Bluetooth above all, is still saying the last word when the sound has ended: Scout must not hear its own "save it" as the answer. */
  const tail = out => 250 + Math.min(1000, (out.outputLatency || 0) * 1000);
  const call = (service, path, signal, body) => root.fetch(service.base + path, {
    method: 'POST', signal, redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
    headers: { Authorization: 'Bearer ' + service.key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body
  });

  /** After a quiet spell the first reply takes a second or more longer. So when the grower starts to speak, one word is asked for and thrown away. */
  function warm(service) {
    if (Date.now() - used < COOLS) return;
    used = Date.now();
    call(service, '/say', undefined, JSON.stringify({ text: 'Yes.' })).then(got => got.arrayBuffer()).catch(() => {});
  }

  // The voices the farm's service can give her (worker/lrf-plan-sync.js holds what each one is), as they are offered.
  const VOICES = [
    { id: 'sulafat', name: 'Sulafat', kind: 'Gemini, warm' },
    { id: 'callirrhoe', name: 'Callirrhoe', kind: 'Gemini, easy-going' },
    { id: 'aoede', name: 'Aoede', kind: 'Gemini, bright' },
    { id: 'mary-full', name: 'Mary, more expressive', kind: 'ElevenLabs' },
    { id: 'mary', name: 'Mary, as she was', kind: 'ElevenLabs, the quick one' }
  ];
  /** Keep one of them for her, on every device. @returns true once the service has it. The sentences kept here were in the other voice. */
  const keep = (service, id) =>
    call(service, '/voice', AbortSignal.timeout(WAIT), JSON.stringify({ voice: id })).then(async got => {
      if (got.ok) await root.caches?.delete(SHELF).catch(() => {});
      return got.ok;
    }, () => false);

  // ── her own sentences, kept on this device ──
  // A sentence that is the same words every time is made once and kept: it starts at once, costs nothing to say again, and needs no signal.
  // The page isn't told which voice is hers, so each is made again after a month: a voice changed on another device reaches this one then.
  const SHELF = 'scout-said', MONTH = 30 * 86400000;    // a name of its own: the page's own store drops every older one that starts with lrf-
  const nameOf = text => `${root.location.origin}/scout-said/${encodeURIComponent(text)}`;
  const shelf = async () => (root.caches && root.location.protocol.startsWith('http') ? root.caches.open(SHELF) : null);
  const fromShelf = async text => (await shelf().catch(() => null))?.match(nameOf(text));
  const toShelf = async (text, sound) => (await shelf())?.put(nameOf(text), new Response(sound, { headers: { 'x-made': String(Date.now()) } }));
  async function made(service, text, signal) {
    const got = await call(service, '/say', signal, JSON.stringify({ text }));
    if (!got.ok) throw Error();
    used = Date.now();
    return got.arrayBuffer();
  }
  let recording = false;
  /** Makes the sentences that are not kept yet, or were made more than a month ago, one after another. The first that can't be made ends it, until it is asked again. */
  async function record(service, texts) {
    if (recording) return;
    recording = true;
    try {
      if (!(await shelf())) return;
      for (const text of texts) {
        const had = await fromShelf(text);
        if (had && Date.now() - Number(had.headers.get('x-made')) < MONTH) continue;
        await toShelf(text, await made(service, text, AbortSignal.timeout(SAMPLE)));
      }
    } catch (_) {
      // no signal, or the day's limit: what is missing is made as it is said
    } finally {
      recording = false;
    }
  }
  async function soundOf(service, { text, own }, signal) {
    const had = own ? null : await fromShelf(text);
    if (had) return had.arrayBuffer();
    const sound = await made(service, text, signal);
    if (!own) toShelf(text, sound.slice(0)).catch(() => {});
    return sound;
  }
  /**
   * Say several sentences as one reply: parts [{ text, own }], `own` where it holds something of the grower's and is not kept. All are fetched at once, and
   * said in turn. done(how, rest) as in say(), where `rest` is what was not said, for the device's voice to go on with.
   */
  function sayParts(service, parts, done) {
    const out = wake(), ctl = new AbortController(), sounds = parts.map(part => soundOf(service, part, ctl.signal));
    let over = false, source = null, at = 0, timer = 0;
    for (const sound of sounds) sound.catch(() => {});   // one that failed is told when its turn comes
    const end = how => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      ctl.abort();
      source?.stop();
      done(how, parts.slice(at).map(part => part.text));
    };
    async function play() {
      timer = setTimeout(() => end(false), WAIT);
      const sound = await out.decodeAudioData(await sounds[at]);
      if (over) return;
      session('playback');
      if (out.state !== 'running') await out.resume();
      if (over) return;
      clearTimeout(timer);
      source = out.createBufferSource();
      source.buffer = sound;
      source.connect(out.destination);
      source.onended = () => {
        source = null;
        if (over) return;
        if (++at < parts.length) return play().catch(() => end(false));
        setTimeout(() => end(true), tail(out));
      };
      source.start();
    }
    play().catch(() => end(false));
    return () => end(null);
  }

  /**
   * Say one reply in Scout's voice, or in `service.voice` where it names one as a sample. done(true) when it has been said to its end, done(false) when it could not be started (use the
   * device's voice), done(null) when it was stopped. @returns a function that stops it.
   */
  function say(service, text, done) {
    const out = wake(), ctl = new AbortController();
    let over = false, source = null, playing = false;
    const end = how => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      ctl.abort();
      if (playing) source.stop();
      done(how);
    };
    const timer = setTimeout(() => end(false), service.voice ? SAMPLE : WAIT);
    (async () => {
      const got = await call(service, '/say', ctl.signal, JSON.stringify({ text, ...(service.voice ? { voice: service.voice } : {}) }));
      if (!got.ok) throw Error();
      used = Date.now();
      const sound = await out.decodeAudioData(await got.arrayBuffer());
      if (over) return;
      session('playback');
      if (out.state !== 'running') await out.resume();
      if (over) return;
      source = out.createBufferSource();
      source.buffer = sound;
      source.connect(out.destination);
      source.onended = () => {
        playing = false;
        setTimeout(() => end(true), tail(out));
      };
      source.start();
      playing = true;
      clearTimeout(timer);
    })().catch(() => end(false));
    return () => end(null);
  }

  // The microphone's samples, brought down to 16,000 a second: each one kept is the mean of those it stands for.
  function squeezer(from) {
    const step = from / RATE;
    let sum = 0, n = 0, at = 0;
    return samples => {
      const out = [];
      for (const v of samples) {
        sum += v;
        n++;
        at++;
        if (at < step) continue;
        out.push(Math.max(-1, Math.min(1, sum / n)) * 32767);
        sum = n = 0;
        at -= step;
      }
      return Int16Array.from(out);
    };
  }
  function wav(chunks) {
    const size = chunks.reduce((n, c) => n + c.byteLength, 0), head = new DataView(new ArrayBuffer(44));
    const word = (at, text) => [...text].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
    const two = (at, n) => head.setUint16(at, n, true), four = (at, n) => head.setUint32(at, n, true);
    word(0, 'RIFF');
    four(4, 36 + size);
    word(8, 'WAVEfmt ');
    four(16, 16);
    two(20, 1);            // plain samples
    two(22, 1);            // one channel
    four(24, RATE);
    four(28, RATE * 2);
    two(32, 2);
    two(34, 16);
    word(36, 'data');
    four(40, size);
    return new Blob([head, ...chunks], { type: 'audio/wav' });
  }
  const EAR = 'registerProcessor("scout-ear",class extends AudioWorkletProcessor{process(i){const c=i[0][0];if(c)this.port.postMessage(c.slice());return true}})';

  const canHear = () => !!(root.WebSocket && root.AudioWorkletNode && root.navigator?.mediaDevices?.getUserMedia);

  /**
   * Listen until the grower has stopped talking. Call it inside the press.
   *   began()             the microphone is on
   *   words(text, soon)   what has been said so far; soon: the grower has probably finished
   *   ended(reason, more) the microphone is off; reason, when it was not the grower who ended it; more: heard() or clip() is still to come
   *   heard(text, cut)    the whole of it, after ended(); cut: the twenty seconds ran out, so it may be half a sentence
   *   clip(blob, cut)     the live line did not hold: the same sound as a recording, to be written down the way it was before
   *   patience            milliseconds to wait for the first word, where there may well be none; then it ends by itself
   * @returns a function that stops and throws everything away, with .finish() for the press that means "I have finished".
   */
  function hear(service, { began, words, ended, heard, clip, patience }) {
    const ctl = new AbortController(), held = [];
    let over = false, off = false, stream = null, tap = null, line = null, open = false, lost = false, late = false, ending = null;
    let top = 0, quiet = 0, spoke = false, idle = null;

    const still = (reason, more) => {                  // the microphone off, once: the phone's own recording light goes out
      if (off) return;
      off = true;
      clearTimeout(timer);
      clearTimeout(idle);
      stream?.getTracks().forEach(t => t.stop());
      tap?.disconnect();
      ended(reason, !!more);
    };
    const close = () => {
      over = true;
      clearTimeout(ending);
      ctl.abort();
      line?.close(1000);
    };
    const settle = (tell, reason) => {                 // one end, whichever comes first
      if (over) return;
      close();
      still(reason, tell);
      tell?.();
    };
    const stop = reason => settle(null, typeof reason === 'string' ? reason : undefined);
    const recorded = () => settle(() => clip(wav(held), late));
    // the line is gone, or was too slow to open: go on recording, and end after a second or so of quiet
    const drop = () => {
      if (over || lost) return;
      lost = true;
      open = false;
      line?.close();
      if (off) recorded();
    };
    stop.finish = () => {
      if (over || off) return;
      if (!held.length) return stop();                 // pressed again before the microphone was on
      still(undefined, true);
      if (!open) return recorded();
      // quiet is what tells the listener that the grower has finished; if that does not bring the words, the recording does
      const hush = new Int16Array(RATE / 10);
      for (let i = 0; i < 15; i++) line.send(hush.buffer);
      ending = setTimeout(recorded, 2500);
    };
    const timer = setTimeout(() => {
      late = true;
      stop.finish();
    }, LONGEST);

    function sound(piece) {
      if (over || off || !piece.length) return;
      held.push(piece);
      const loud = Math.sqrt(piece.reduce((s, v) => s + v * v, 0) / piece.length) / 32767;
      top = Math.max(top, loud);
      if (open) return line.send(piece.buffer);
      if (!lost) return;                               // quiet is judged against the grower's own voice, so that a fan going all the while is not taken for speech
      if (top < 0.012 || loud > top / 4) quiet = 0;
      else if ((quiet += (piece.length / RATE) * 1000) > QUIET) stop.finish();
    }
    async function join() {
      setTimeout(() => open || drop(), JOIN);
      const got = await call(service, '/hear', ctl.signal);
      if (!got.ok) return drop();
      const { ticket } = await got.json();
      if (over || off || lost) return drop();
      line = new root.WebSocket(service.base.replace(/^http/, 'ws') + '/hear', ['scout', ticket]);
      line.onopen = () => {
        if (over || off) return drop();
        for (const piece of held) line.send(piece.buffer);
        open = true;
      };
      line.onmessage = e => {
        let said;
        try {
          said = JSON.parse(e.data);
        } catch {
          return;
        }
        if (over || typeof said.text !== 'string') return;
        spoke = spoke || !!said.text;
        if (!said.done) return words(said.text, !!said.soon);
        if (!said.text) return recorded();             // no words in it: the recording is asked, and says so
        settle(() => heard(said.text, late || !!said.cut));
      };
      line.onerror = line.onclose = drop;
    }

    (async () => {
      const mic = wake();
      session('play-and-record');
      const lining = join().catch(drop);               // beside the microphone, not after it: nothing said is waited for
      try {
        const got = await root.navigator.mediaDevices.getUserMedia({ audio: true });
        if (over) return got.getTracks().forEach(t => t.stop());
        stream = got;
        if (mic.state !== 'running') await mic.resume();
        if (!mic.scoutEar) {
          const url = URL.createObjectURL(new Blob([EAR], { type: 'text/javascript' }));
          await mic.audioWorklet.addModule(url);
          URL.revokeObjectURL(url);
          mic.scoutEar = true;
        }
        if (over) return;
        const ear = new root.AudioWorkletNode(mic, 'scout-ear', { numberOfOutputs: 0 }), squeeze = squeezer(mic.sampleRate);
        let wait = [], count = 0;
        ear.port.onmessage = ({ data }) => {           // pieces of about a twelfth of a second
          wait.push(data);
          if ((count += data.length) < mic.sampleRate / 12) return;
          const all = new Float32Array(count);
          let at = 0;
          for (const w of wait) {
            all.set(w, at);
            at += w.length;
          }
          wait = [];
          count = 0;
          sound(squeeze(all));
        };
        tap = mic.createMediaStreamSource(stream);
        tap.connect(ear);
        began();
        // words tell whether the grower has spoken; with no line, only how loud it has been
        if (patience) idle = setTimeout(() => (open ? spoke : top > 0.02) || stop(), patience);
        await lining;
      } catch (e) {
        stop(e?.name === 'NotAllowedError' ? 'The microphone is blocked for this page. Allow it in the browser’s settings, or type your request.'
          : 'No microphone could be used. Type your request.');
      }
    })();
    return stop;
  }

  root.LRFScoutVoice = { VOICES, keep, wake, warm, say, sayParts, record, hear, canHear };
})(window);
