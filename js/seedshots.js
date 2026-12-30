/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The seed wall's eyes: photos of a tipped-out lot, from the phone's camera as it stands over the table or from files, the seed in them
 * counted (js/seedeye.js) by a thread beside the page, and the photo each lot was counted from kept on this device.
 *
 * No photo leaves the device: nothing here speaks to a network, and what is kept is in a database of this browser's own, not in the plan.
 */
(function (root) {
  'use strict';
  /** The longest side a photo is counted at, and the one it is kept at: a season of a few hundred lots is a few dozen megabytes. */
  const SIDE = 2400, KEPT = 1100, DB = 'lrf-next-seedshots', LOOK = 200, SMALL = [96, 128];
  /** Of the small picture: how much changes when a hand moves in it, and how little when the same lot still lies there. */
  const MOVES = 0.004, SAME = 0.0004, STEP = 14;

  /** The share of two small gray pictures that differs. The light of the whole picture may shift, as a camera sets itself, without anything moving. */
  function differ(a, b) {
    let sum = 0, n = 0;
    for (let i = 0; i < a.length; i++) sum += b[i] - a[i];
    const shift = sum / a.length;
    for (let i = 0; i < a.length; i++) if (Math.abs(b[i] - a[i] - shift) > STEP) n++;
    return n / a.length;
  }
  /**
   * When to take the picture: once hands have moved in it and everything has then lain still, so that no press is needed.
   * see(gray, now) is true once for each time that happens. taken(gray): the lot lying there now is counted, and is not counted again
   * while it still lies there. again(): take the next still picture whether or not anything moves first.
   */
  function steady(rest = 1200) {
    let last = null, old = null, moved = true, since = null;
    return {
      see(gray, now) {
        const moving = !last || differ(last, gray) > MOVES;
        last = gray;
        if (moving || since == null) {
          since = now;
          moved = moved || moving;
          return false;
        }
        if (!moved || now - since < rest) return false;
        moved = false;
        return !old || differ(old, gray) > SAME;
      },
      taken() {
        old = last;
      },
      again() {
        old = null;
        moved = true;
        since = null;
      }
    };
  }

  /** A picture as a canvas no larger than `side`, from a video, a photo or another canvas. */
  function drawn(from, w, h, side) {
    const k = Math.min(1, side / Math.max(w, h)), canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * k));
    canvas.height = Math.max(1, Math.round(h * k));
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(from, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
  /** A photo as large as it was taken, up to `side`: a label's code needs more of it than seed does. */
  async function fromFile(file, side = SIDE) {
    const bitmap = await createImageBitmap(file);
    try {
      return drawn(bitmap, bitmap.width, bitmap.height, side);
    } finally {
      bitmap.close();
    }
  }

  // ── counting, beside the page ──
  let worker = null, jobs = new Map(), nth = 0;
  function hire() {
    const source = `const eye = (${root.LRFSeedEye.make})();\nself.onmessage = e => { const { id, image } = e.data; try { self.postMessage({ id, found: eye.countSeeds(image) }); } catch (error) { self.postMessage({ id, wrong: String(error) }); } };`;
    const address = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    worker = new Worker(address);
    URL.revokeObjectURL(address);
    worker.onmessage = e => {
      const job = jobs.get(e.data.id);
      jobs.delete(e.data.id);
      if (job) job(e.data.found || null);
    };
    // a thread that can't start or breaks: what it held is counted on the page instead
    worker.onerror = () => {
      worker = null;
      const held = [...jobs.values()];
      jobs = new Map();
      for (const job of held) job(null);
    };
  }
  /** A copy of a photo with the codes on its labels painted over in the color round them: the small squares of a code look like seed. */
  function bare(canvas, spots) {
    const copy = drawn(canvas, canvas.width, canvas.height, Infinity), pen = copy.getContext('2d');
    for (const at of spots) {
      const mid = [0, 1].map(i => at.reduce((sum, q) => sum + q[i], 0) / at.length), ring = k => at.map(q => [0, 1].map(i => Math.round((mid[i] + (q[i] - mid[i]) * k) * (i ? copy.height : copy.width))));
      const round = ring(1.24).filter(([x, y]) => x >= 0 && y >= 0 && x < copy.width && y < copy.height).map(([x, y]) => pen.getImageData(x, y, 1, 1).data);
      const middle = i => round.map(c => c[i]).sort((a, b) => a - b)[Math.floor(round.length / 2)];
      if (!round.length) continue;
      pen.fillStyle = `rgb(${middle(0)} ${middle(1)} ${middle(2)})`;
      pen.beginPath();
      ring(1.18).forEach(([x, y]) => pen.lineTo(x, y));
      pen.fill();
    }
    return copy;
  }
  /** What is in a photo: js/seedeye.js's answer, its marks as shares of the photo's width and height. spots: the corners of the codes in it, which are no seed. */
  async function count(photo, spots = []) {
    const canvas = spots.length ? bare(photo, spots) : photo, image = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height), { width, height } = image;
    let found = null;
    try {
      if (!worker) hire();
      found = await new Promise(done => {
        jobs.set(++nth, done);
        worker.postMessage({ id: nth, image: { data: image.data, width, height } });
      });
    } catch (_) { /* no threads in this browser */ }
    if (!found) found = root.LRFSeedEye.countSeeds(image);
    return { ...found, width, height, marks: found.marks.map(m => [m.x / width, m.y / height, m.r / width]) };
  }

  // ── the camera over the table ──
  const canSee = () => !!(root.navigator.mediaDevices && root.navigator.mediaDevices.getUserMedia);
  /**
   * Look at the table through `video`. ready(canvas): a lot has come to lie still. lost(): the camera has been taken away.
   * @returns { stop, again, taken }; it throws where the grower says no or there is no camera.
   */
  async function look(video, { ready, lost }) {
    const stream = await root.navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } });
    const eye = steady(), small = document.createElement('canvas'), [w, h] = SMALL, pen = small.getContext('2d', { willReadFrequently: true });
    let over = false, timer = 0, lock = null;
    // the phone stands over the table for an hour and nobody touches it: without this its screen goes dark. A phone may also stop the picture while it is put away.
    const awake = () => {
      if (!over && root.document.visibilityState === 'visible' && video.paused && video.srcObject) video.play().catch(() => {});
      if (!over && root.document.visibilityState === 'visible' && root.navigator.wakeLock) root.navigator.wakeLock.request('screen').then(got => {
        if (over) got.release();
        else lock = got;
      }).catch(() => {});
    };
    const stop = () => {
      over = true;
      clearInterval(timer);
      root.document.removeEventListener('visibilitychange', awake);
      stream.getTracks().forEach(t => t.stop());
      video.srcObject = null;
      if (lock) lock.release().catch(() => {});
    };
    small.width = w;
    small.height = h;
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    try {
      await video.play();
    } catch (error) {
      stop();
      throw error;
    }
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      if (over) return;
      stop();
      lost();
    });
    awake();
    root.document.addEventListener('visibilitychange', awake);
    timer = setInterval(() => {
      if (!video.videoWidth || video.paused) return;
      pen.drawImage(video, 0, 0, w, h);
      const { data } = pen.getImageData(0, 0, w, h), gray = new Uint8Array(w * h);
      for (let i = 0; i < gray.length; i++) gray[i] = (data[i * 4] * 3 + data[i * 4 + 1] * 6 + data[i * 4 + 2]) / 10;
      if (eye.see(gray, performance.now())) ready(drawn(video, video.videoWidth, video.videoHeight, SIDE));
    }, LOOK);
    return { stop, again: eye.again, taken: eye.taken };
  }

  // ── the photo a lot was counted from ──
  const base = (mode, run) => new Promise((resolve, reject) => {
    if (!root.indexedDB) {
      resolve(undefined);
      return;
    }
    const open = root.indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('lots');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('lots', mode), asked = run(tx.objectStore('lots'));
      tx.oncomplete = () => {
        db.close();
        resolve(asked.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
  let keeping = Promise.resolve();   // the photo on its way in: a lot opened again right after its count waits for it
  /** Keep a lot's photo, in place of an older one. A device with no room left still has the count, which is in the plan. */
  function keep(lotId, canvas, said) {
    const done = put(lotId, canvas, said);
    keeping = done.catch(() => {});
    return done;
  }
  async function put(lotId, canvas, { marks, count: seeds }) {
    const less = drawn(canvas, canvas.width, canvas.height, KEPT), photo = await new Promise(done => less.toBlob(done, 'image/jpeg', 0.82));
    if (photo) await base('readwrite', lots => lots.put({ photo, width: less.width, height: less.height, marks, count: seeds }, lotId));
  }
  const kept = lotId => keeping.then(() => base('readonly', lots => lots.get(lotId))).then(found => found || null, () => null);

  const less = canvas => (Math.max(canvas.width, canvas.height) > SIDE ? drawn(canvas, canvas.width, canvas.height, SIDE) : canvas);

  const api = { steady, fromFile, less, count, canSee, look, keep, kept };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFSeedShots = api;
})(typeof window === 'undefined' ? globalThis : window);
