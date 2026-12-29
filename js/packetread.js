/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* New seed packets known by the codes printed on their labels: which product, size and lot each packet in a photo is, and which lot of
 * the seed stock that makes it.
 *
 * No photo leaves the device: the reader (readers/zxing.js) is served with the planner and runs in a thread beside the page. It is not
 * loaded until a photo is read. A code holds no year and no amount, so a size nobody has given yet is asked and never guessed.
 */
(function (root) {
  'use strict';
  const SL = root.LRFSeedLib || require('./seedlib.js');

  // ── what a code says ──
  /**
   * Johnny's: product, size and lot, "5576.48-116529". High Mowing: product and size, "7282-C", and on the same label once more with
   * something that isn't the lot, "7282-C;VIT31-14". Any other code is no packet's.
   */
  const RULES = [/^(\d{3,5}[A-Z]{0,2})(\.\d{1,3})?-(\d{4,8})$/, /^(\d{3,5})(-[A-Z]{1,2})(?:;.*)?$/];
  function read(text) {
    const said = String(text || '').trim().toUpperCase(), found = RULES.map(rule => rule.exec(said)).find(Boolean);
    return found ? { code: found[1] + (found[2] || ''), base: found[1], lot: found[3] || '' } : null;
  }
  const baseOf = code => String(code || '').trim().toUpperCase().replace(/[.-][A-Z0-9]{1,3}$/, '');
  /** One code to a packet, of the codes in a picture: where a label says its product twice, the longer code stands for it. */
  function onePer(codes) {
    const mid = c => [0, 1].map(i => c.at.reduce((sum, q) => sum + q[i], 0) / c.at.length), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const ours = codes.filter(c => read(c.text)), long = ours.filter(c => c.text.includes(';')), used = new Set();
    // on one label the two stand closer together than the long one is wide; on the next packet they don't
    for (const c of long) {
      const reach = 1.35 * Math.max(far(c.at[0], c.at[1]), far(c.at[1], c.at[2])), near = ours.filter(x => !long.includes(x) && !used.has(x) && read(x.text).code === read(c.text).code && far(mid(x), mid(c)) < reach).sort((a, b) => far(mid(a), mid(c)) - far(mid(b), mid(c)))[0];
      if (near) used.add(near);
    }
    return ours.filter(c => !used.has(c));
  }
  /** The same packets seen twice are not twice as many: of several looks at one table the fullest counts. */
  function gather(looks) {
    const by = new Map();
    for (const look of looks) {
      const now = new Map();
      for (const { text } of look) {
        const said = read(text);
        if (!said) continue;
        const id = `${said.code}|${said.lot}`, one = now.get(id) || { id, ...said, n: 0 };
        one.n++;
        now.set(id, one);
      }
      for (const [id, one] of now) if (!by.has(id) || by.get(id).n < one.n) by.set(id, one);
    }
    return [...by.values()];
  }

  // ── which lot of the stock it is ──
  /**
   * What each kind of packet seen means for the stock.
   * rows: the count's rows (js/seedlib.js, countList); lots: every lot; varieties: the plan's.
   * Gives for each { id, code, lot, n, variety, does, size, open }. does: the steps that take it in, in order,
   *   { count: lot id } its packets are all there; { receive: lot id, n } it was on order; { add: n } packets no lot holds yet.
   * size: seeds in one packet, 0 where it has to be asked. open: the list has seed gone from it, so the packet may be a started one.
   * takes: how many packets that is. No variety: the code is on no variety of the plan. Nothing in does: these packets are counted already,
   * or `some` of a lot of several are here and the rest are not.
   */
  function match(seen, { rows, lots, varieties }) {
    const used = new Set(), held = rows.filter(r => r.lot && r.unit === 'seeds'), waits = lots.filter(l => l && l.deleted !== true && l.unit === 'seeds' && SL.lifeOf(l) === 'ordered');
    const codeOf = l => String(l.productCode || '').trim().toUpperCase();
    return seen.map(p => {
      const ids = new Set(varieties.filter(v => baseOf(v.sku) === p.base).map(v => v.id));
      for (const l of [...held.map(r => r.lot), ...waits]) if (baseOf(l.productCode) === p.base && l.key.startsWith('v:')) ids.add(l.key.slice(2));
      const variety = ids.size === 1 ? varieties.find(v => ids.has(v.id)) || null : null, out = { ...p, variety, does: [], size: 0, open: false, some: 0, takes: 0 };
      if (!variety) return out;
      const key = `v:${variety.id}`, mine = [...held.filter(r => r.stockKey === key).map(r => ({ lot: r.lot, mark: !!r.mark, packet: r.packet })), ...waits.filter(l => l.key === key).map(l => ({ lot: l, mark: false, packet: SL.packetOf({ lots, adjustments: [] }, l), waits: true }))];
      const known = lots.find(l => l && codeOf(l) === p.code && l.packSize > 0 && l.unit === 'seeds');
      out.size = known ? known.packSize : 0;
      // the lot number has to be the same where the list has one, and so has the size where both say it: one lot is sold in packets of 50 and of 250
      const sameSize = l => !codeOf(l) || codeOf(l) === p.code || codeOf(l) === p.base, started = x => !x.waits && x.lot.quantity < SL.packetsHold(x.packet, x.packet.packs);
      const like = mine.filter(x => !used.has(x.lot.id) && x.lot.quantity > 0 && sameSize(x.lot) && (x.lot.lotNumber ? (p.lot ? x.lot.lotNumber.toUpperCase() === p.lot : codeOf(x.lot) === p.code) : codeOf(x.lot) && baseOf(codeOf(x.lot)) === p.base));
      // a lot with no number on the list and seed gone from it is a started packet: a sealed one like it is another
      const fits = like.filter(x => x.lot.lotNumber || x.mark || !started(x));
      out.open = like.some(x => !x.mark && started(x));
      let left = p.n;
      for (const x of fits.filter(y => y.mark)) {
        used.add(x.lot.id);
        left -= x.packet.packs;
      }
      for (const x of fits.filter(y => !y.mark).sort((a, b) => !!a.waits - !!b.waits)) {
        if (left <= 0) break;
        const packs = x.packet.packs;
        if (x.waits && SL.packetsApart(x.lot) === packs) out.does.push({ receive: x.lot.id, n: Math.min(packs, left) });
        else if (packs <= left) out.does.push({ count: x.lot.id });
        else {
          out.some = left;   // fewer than the lot has: the others are open or elsewhere, so the lot is judged by the grower
          left = 0;
          continue;
        }
        used.add(x.lot.id);
        if (!out.size) out.size = x.packet.size;
        left -= packs;
      }
      if (left > 0) out.does.push({ add: left });
      out.takes = out.some ? 0 : Math.min(p.n, out.does.reduce((sum, d) => sum + (d.add || d.n || mine.find(x => x.lot.id === d.count).packet.packs), 0));
      return out;
    });
  }
  /** The stock with these packets taken in, each as full as its label says. sizes: seeds in one packet, by the label's code, where it was asked. */
  function take(inventory, packets, sizes, ctx) {
    let lib = inventory;
    for (const p of packets) for (const step of p.does) {
      if (step.add) {
        const size = sizes.get(p.code) || p.size;
        if (!(size > 0)) throw new Error(`How many seeds does the ${p.variety.name} packet say?`);
        lib = SL.countAdd(lib, { key: `v:${p.variety.id}`, unit: 'seeds', quantity: size * step.add, packSize: size, packs: step.add, supplier: SL.supplierOf(p.variety), lotNumber: p.lot, productCode: p.code }, { ...ctx, name: p.variety.name });
        continue;
      }
      const id = step.receive || step.count;
      if (step.receive) lib = SL.receiveLot(lib, id, ctx, { packs: step.n, lotNumber: p.lot || undefined });
      const lot = lib.lots.find(l => l.id === id), packet = SL.packetOf(lib, lot);
      if (!lot.lotNumber && p.lot) lib = SL.updateLot(lib, id, { lotNumber: p.lot }, 'details', ctx) || lib;
      lib = SL.countLot(lib, id, { quantity: SL.packetsHold(packet, packet.packs) }, ctx);
    }
    return lib;
  }

  // ── reading a photo, beside the page ──
  let worker = null, jobs = new Map(), nth = 0;
  function hire() {
    const at = file => JSON.stringify(new URL(`readers/${file}`, root.document.baseURI).href);
    const source = `importScripts(${at('zxing.js')});
      ZXingWASM.prepareZXingModule({ overrides: { locateFile: () => ${at('zxing.wasm')} } });
      self.onmessage = async e => {
        const { id, image } = e.data;
        try {
          const found = await ZXingWASM.readBarcodes(image, { tryHarder: true, maxNumberOfSymbols: 60, formats: ['QRCode', 'DataMatrix', 'Code128', 'Code39'] });
          self.postMessage({ id, found: found.filter(c => c.isValid).map(c => ({ text: c.text, at: ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'].map(k => [c.position[k].x, c.position[k].y]) })) });
        } catch (error) {
          self.postMessage({ id, wrong: String(error) });
        }
      };`;
    const address = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    worker = new Worker(address);
    worker.onmessage = e => {
      const job = jobs.get(e.data.id);
      jobs.delete(e.data.id);
      if (job) job(e.data.found || null);
    };
    // a reader that can't start: the packets are marked by hand, as before
    worker.onerror = () => {
      worker = null;
      const held = [...jobs.values()];
      jobs = new Map();
      for (const job of held) job(null);
    };
  }
  /** One file that holds the whole planner is opened from a disk, where no reader can be fetched. */
  const can = () => /^http/.test(root.location.protocol) && typeof root.Worker === 'function' && typeof root.WebAssembly === 'object';
  /** The packets' codes in a picture, one to a packet, their corners as shares of its width and height; null where they can't be read on this device. */
  async function codes(canvas) {
    if (!can()) return null;
    const { width, height } = canvas, data = canvas.getContext('2d').getImageData(0, 0, width, height);
    let found = null;
    try {
      if (!worker) hire();
      found = await new Promise(done => {
        jobs.set(++nth, done);
        worker.postMessage({ id: nth, image: data });
      });
    } catch (_) { /* no threads in this browser */ }
    return found && onePer(found).map(c => ({ text: c.text, at: c.at.map(([x, y]) => [x / width, y / height]) }));
  }

  const api = { read, baseOf, onePer, gather, match, take, codes, can };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFPacketRead = api;
})(typeof window === 'undefined' ? globalThis : window);
