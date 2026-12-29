/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The painter (#1389): draws gardens into finished pictures away from the page, in a thread of its own, so that nothing is drawn while the
 * Map moves.
 *
 *   const studio = new LRFMapPaint.Studio();
 *   await studio.open(colors)                     starts the painter's thread. Where there can be none it paints here, between frames
 *   studio.photos(Map of key => Blob)             the pictures it may need; those it has are not sent again
 *   studio.ask(place, job, urgency, done)         job.what: 'garden' (from the whole farm, if not said), 'opened', 'cast' or 'yearRows' (js/mapopen.js), 'land' (js/mapland.js), 'terraces' (js/mapterrace.js) or 'scene' (js/mapscene.js). One job for a place at a time: a newer wish takes the older one's place in the line.
 *                                                 done(picture, box, pieces): a canvas or bitmap, where it lies in the Map's units, and, with
 *                                                 job.run, every changed bed as it was and as it is
 *   studio.hurry(place, job, urgency), studio.drop(place), studio.idle(), studio.apart    apart: is there a thread of its own?
 *
 *   await LRFMapPaint.once(job)                   one picture without words, by a thread of its own that ends with it; null where there can be none
 *
 * The thread starts from the text of the functions that draw (LRFMapDraw.make, `make` here and the two it is given), never from a file of its own, so it
 * is the same on the site and in the one-file copy, which has no second file to load.
 */
(function (root) {
  'use strict';
  function make(draw, open) {
    'use strict';
    const MARGIN = 34, FRONT = 20, LARGEST = 6144;   // points along a picture's longer side: a long garden, near, on a screen with small points
    // drawn by the processor, not the graphics card: the card then has only finished pictures to show, and never waits for a shadow while the Map moves
    const pen = c => c.getContext('2d', { willReadFrequently: true });
    function canvas(w, h) {
      const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h));
      if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(W, H);
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      return c;
    }
    /** A garden and the light round it. job: { spec, S, dpr, near: the sheets it may shine on, run: { was: the spec before, ids } }. */
    function garden({ spec, S, dpr, run, near }) {
      const q = spec.sheet, K = S * dpr, pad = Math.ceil(MARGIN * dpr), L = Math.floor(q[0] * K) - pad, T = Math.floor(q[1] * K) - pad;
      const W = Math.ceil((q[0] + q[2]) * K) + pad - L, H = Math.ceil((q[1] + q[3]) * K) + pad + (spec.house ? Math.ceil(FRONT * dpr) : 0) - T,   // a house's front wall and its shadow lie below its beds
         f = Math.min(1, LARGEST / Math.max(W, H)), o = { S, ox: L / K, oy: T / K, near };
      const c = canvas(W * f, H * f), g = pen(c), box = [L / K, T / K, W / K, H / K];
      g.scale(f * dpr, f * dpr);
      draw.garden(g, spec, o);
      if (!run || f < 1) return { c, box };
      const sets = [['old', draw.ready(run.was, o)], ['new', draw.ready(spec, o)]], pieces = [];
      for (const id of run.ids) {
        const place = draw.snap(g, sets[1][1].beds.find(b => b.id === id).q);
        for (const [kind, set] of sets) {
          const p = canvas(place[2] * dpr, place[3] * dpr), x = pen(p);
          x.scale(dpr, dpr);
          draw.one(x, set, id, [0, 0, place[2], place[3]]);
          pieces.push({ kind, id, c: p, box: place });
        }
      }
      return { c, box, pieces };
    }
    return { garden, ...open };
  }

  /** What the painter's thread does with what it is sent. It runs there, never here. */
  function thread(draw, paint) {
    'use strict';
    const pictures = {};
    draw.photos(key => pictures[key]);
    const TAKES = {
      async start({ colors, font }) {
        if (font) {
          const face = new FontFace('Instrument Sans', font, { weight: '400 700' });
          await face.load();
          self.fonts.add(face);
        }
        draw.wear(colors);
        postMessage({ said: 'ready' });
      },
      async photos({ list, n }) {
        await Promise.all(list.map(async ([key, blob]) => {
          pictures[key] = await createImageBitmap(blob).catch(() => null);   // a picture that can't be read is a bed without one
        }));
        draw.photos(key => pictures[key]);
        postMessage({ said: 'photos', n });
      },
      paint({ job }) {
        draw.dress(job.ground);
        const { c, box, pieces } = paint[job.what || 'garden'](job), picture = c && c.transferToImageBitmap(), small = pieces && pieces.map(p => ({ ...p, c: p.c.transferToImageBitmap() }));
        postMessage({ said: 'picture', picture, box, pieces: small }, [...(picture ? [picture] : []), ...(small || []).map(p => p.c)]);
      }
    };
    self.onmessage = async e => {
      try {
        await TAKES[e.data.take](e.data);
      } catch (error) {
        postMessage({ said: 'failed', take: e.data.take, n: e.data.n, why: String(error) });
      }
    };
  }

  /** The page's own letters as a font the thread can load: their address, made whole. */
  function fontSource() {
    for (const sheet of document.styleSheets) {
      let rules = [];
      try {
        rules = [...sheet.cssRules];
      } catch (_) { /* a sheet from elsewhere is not the page's own */ }
      const face = rules.find(r => r.type === CSSRule.FONT_FACE_RULE && /Instrument Sans/.test(r.style.getPropertyValue('font-family')));
      if (face) return face.style.getPropertyValue('src').replace(/url\("?([^")]+)"?\)/, (_, url) => `url("${new URL(url, sheet.href || document.baseURI)}")`);
    }
    return 'local("Instrument Sans")';
  }

  /** A painter's thread, ready for work. One that can't start is ended, and its source is never kept. */
  async function hire(colors, font) {
    const source = `const draw = (${root.LRFMapDraw.make})((${root.LRFTowerPic.make})(), { make: ${root.LRFMapCrates.make} }), paint = (${make})(draw, { ...(${root.LRFMapOpen.make})(draw), ...(${root.LRFMapLand.make})(), ...(${root.LRFMapTerrace.make})(), ...(${root.LRFMapScene.make})() });\n(${thread})(draw, paint);`;
    const address = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    let worker = null;
    try {
      worker = new Worker(address);
      await new Promise((ready, no) => {
        worker.onerror = e => no(new Error(e.message || 'no painter'));
        worker.onmessage = e => (e.data.said === 'ready' ? ready() : no(new Error(e.data.why)));
        worker.postMessage({ take: 'start', colors, font });
      });
    } catch (error) {
      if (worker) worker.terminate();
      throw error;
    } finally {
      URL.revokeObjectURL(address);
    }
    worker.onerror = null;
    return worker;
  }
  /** One picture without words, by a thread that ends with it: { picture, pieces }, or null where there is no thread. It is never painted on the page, which someone is using, and leaves the Map's own drawing as it is. */
  async function once(job) {
    const worker = await hire({}).catch(() => null);
    if (!worker) return null;
    const m = await new Promise(done => {
      worker.onmessage = e => done(e.data);
      worker.postMessage({ take: 'paint', job: { ...job, ground: 'glass-plain' } });
    });
    worker.terminate();
    return m.said === 'picture' ? m : null;
  }

  const SOON = 1500;   // how long the first picture waits for the thread

  class Studio {
    constructor() {
      this.jobs = new Map();
      this.busy = false;
      this.count = 0;
      this.has = new Map();
      this.here = {};
      this.sent = new Map();
      this.sends = 0;
      this.apart = false;
      this.ground = 'glass-plain';   // what the gardens lie on (js/mapdraw.js, dress): set by js/mapback.js
    }
    async open(colors) {
      const Draw = root.LRFMapDraw;
      Draw.wear(colors);
      Draw.photos(key => this.here[key]);
      this.paint = make(Draw, { ...root.LRFMapOpen.make(Draw), ...root.LRFMapLand.make(), ...root.LRFMapTerrace.make(), ...root.LRFMapScene.make() });
      const started = this.start(colors).catch(error => {
        this.why = String(error.message || error);
      });
      await Promise.race([started, new Promise(done => root.setTimeout(done, SOON))]);
    }
    /** The thread. One that comes late (a slow line, the first time) is taken up when it is there; till then the page paints. */
    async start(colors) {
      const worker = await hire(colors, fontSource());
      worker.onmessage = e => this.hears(e.data);
      this.worker = worker;
      const sent = new Map(), missing = () => [...this.has].filter(([key, blob]) => sent.get(key) !== blob);
      for (let list = missing(); list.length; list = missing()) {
        for (const [key, blob] of list) sent.set(key, blob);
        await this.send(list);
      }
      this.apart = true;
    }
    send(list) {
      return new Promise(done => {
        this.sent.set(++this.sends, done);
        this.worker.postMessage({ take: 'photos', list, n: this.sends });
      });
    }
    /** Ends when every picture asked for so far is there, also those an earlier call is still bringing. */
    async photos(map) {
      const list = [...map].filter(([key, blob]) => this.has.get(key) !== blob);
      for (const [key, blob] of list) this.has.set(key, blob);
      if (list.length) this.coming = Promise.all([this.coming, this.apart ? this.send(list) : this.take(list)]);
      await this.coming;
      return list.length > 0;
    }
    /** The page keeps the pictures too, for paper, which is drawn here. */
    async keep() {
      if (!this.apart) return;
      const list = [...this.has].filter(([key]) => !(key in this.here));
      await this.take(list);
    }
    async take(list) {
      await Promise.all(list.map(async ([key, blob]) => {
        this.here[key] = await createImageBitmap(blob).catch(() => null);
      }));
      root.LRFMapDraw.photos(key => this.here[key]);
    }
    /** urgency: the lowest goes first; among equals the one asked first. */
    ask(place, job, urgency, done) {
      job.ground = this.ground;
      this.jobs.set(place, { job, urgency, done, n: this.count++ });
      this.next();
    }
    drop(place) {
      this.jobs.delete(place);
    }
    /** A job already asked for is wanted sooner. False: it is not there any more, another took its place. */
    hurry(place, job, urgency) {
      const waiting = this.jobs.get(place);
      if (!waiting || waiting.job !== job) return this.busy && this.doing === job;
      waiting.urgency = Math.min(waiting.urgency, urgency);
      return true;
    }
    idle() {
      return !this.busy && !this.jobs.size;
    }
    next() {
      if (this.busy || !this.jobs.size) return;
      const [place, first] = [...this.jobs].reduce((a, b) => (b[1].urgency < a[1].urgency || (b[1].urgency === a[1].urgency && b[1].n < a[1].n) ? b : a));
      this.jobs.delete(place);
      this.busy = true;
      this.done = first.done;
      this.doing = first.job;
      if (this.apart) {
        this.worker.postMessage({ take: 'paint', job: first.job });
        return;
      }
      const rest = root.requestIdleCallback || (act => root.setTimeout(act, 8));
      rest(() => {
        root.LRFMapDraw.dress(first.job.ground);
        const { c, box, pieces } = this.paint[first.job.what || 'garden'](first.job), flat = p => (p.transferToImageBitmap ? p.transferToImageBitmap() : p);
        this.hears({ said: 'picture', picture: c && flat(c), box, pieces: pieces && pieces.map(p => ({ ...p, c: flat(p.c) })) });
      }, { timeout: 200 });
    }
    hears(m) {
      if (m.said === 'photos' || m.take === 'photos') {
        this.sent.get(m.n)();
        this.sent.delete(m.n);
        return;
      }
      const done = this.done;
      this.busy = false;
      this.next();
      if (m.said === 'failed') console.error(`The Map could not draw a garden: ${m.why}`);
      else done(m.picture, m.box, m.pieces);
    }
  }
  root.LRFMapPaint = { Studio, make, once };
})(window);
