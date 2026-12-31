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
  const codeText = text => String(text || '').trim().toUpperCase();
  /**
   * Johnny's: product, size and lot, "5576.48-116529". High Mowing: product and size, "7282-C", and on the same label once more with
   * something that isn't the lot, "7282-C;VIT31-14". Any other code is no packet's.
   */
  const RULES = [/^(\d{3,5}[A-Z]{0,2})(\.\d{1,3})?-(\d{4,8})$/, /^(\d{3,5})(-[A-Z]{1,2})(?:;.*)?$/];
  function read(text) {
    const said = codeText(text), found = RULES.map(rule => rule.exec(said)).find(Boolean);
    return found ? { code: found[1] + (found[2] || ''), base: found[1], lot: found[3] || '' } : null;
  }
  /** One kind of packet: the same product, size and lot. */
  const idOf = text => (said => said && `${said.code}|${said.lot}`)(read(text));
  const baseOf = code => codeText(code).replace(/[.-][A-Z0-9]{1,3}$/, '');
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
        const id = idOf(text), one = now.get(id) || { id, ...said, n: 0 };
        one.n++;
        now.set(id, one);
      }
      for (const [id, one] of now) if (!by.has(id) || by.get(id).n < one.n) by.set(id, one);
    }
    return [...by.values()];
  }

  // ── which lot of the stock it is ──
  /** Whether a product code of the list is this packet's product. The two sellers' numbers can be the same: a size tells them apart, and where the list has none, its supplier. */
  function sameProduct(code, supplier, p) {
    const own = codeText(code), seller = SL.supplierKey(supplier);
    if (baseOf(own) !== p.base) return false;
    if (own !== p.base) return own[p.base.length] === (p.code[p.base.length] || '.');
    return !seller || seller === 'farm entry' || seller === (/-/.test(p.code) ? 'highmowing' : 'johnnys');
  }
  /**
   * What each kind of packet seen means for the stock.
   * rows: the count's rows (js/seedlib.js, countList); sizes: seeds in one packet, by the label's code, as the grower has said (0: leave it out);
   * more: the ids of those the grower says are more than the ones counted already.
   * flip: the ids of those the grower has turned the other way: one that may be an old packet is left out until then, any other is taken in.
   * Gives for each { id, code, lot, n, variety, size, ask, does, takes, open, why }.
   *   does: the steps that take it in: { count: lot id } its packets are all there; { receive: lot id, n } it was on order; { add: n } no lot holds them yet.
   *   takes: how many packets that is. ask: nobody has said how many seeds such a packet has, and until then nothing is known of it.
   *   open: the list has a lot like it with seed gone, used up, poured away or set aside, so what lies there may be that packet, whatever else it fits.
   *   why, where nothing is taken: 'product' on no variety, or on two; 'grams' the list keeps it by weight; 'counted' already; 'part' the list's lot is not
   *   whole, or more of it is elsewhere, so it is the grower's to judge; 'unlike' the list has another number of seeds in such a packet; 'out' left out.
   */
  function match(seen, { rows, inventory, varieties, sizes = new Map(), more = new Set(), flip = new Set() }) {
    const lots = inventory.lots.filter(l => l && l.deleted !== true && /^v:/.test(l.key)), byName = new Map(varieties.map(v => [v.id, v]));
    const seeds = lots.filter(l => l.unit === 'seeds'), like = (x, p) => x.key === `v:${p.variety.id}`;
    const shelf = rows.filter(r => r.lot && r.unit === 'seeds' && r.lot.quantity > 0).map(r => ({ lot: r.lot, packet: r.packet, mark: !!r.mark }));
    for (const l of seeds) if (SL.lifeOf(l) === 'ordered') shelf.push({ lot: l, packet: SL.packetOf(inventory, l), waits: true });
    // no packet is expected of these, and an old one may still lie in the bin
    const past = seeds.filter(l => SL.lifeOf(l) !== 'ordered' && !shelf.some(x => x.lot.id === l.id)).map(l => ({ lot: l, packet: SL.packetOf(inventory, l), past: true }));
    for (const x of [...shelf, ...past]) {
      x.code = codeText(x.lot.productCode);
      x.number = codeText(x.lot.lotNumber);
      x.packs = x.packet.packs;
      x.whole = Math.min(x.packs, Math.floor(x.lot.quantity / x.packet.size + 1e-9));   // those of its packets no seed is gone from
      x.free = x.waits ? x.packs : x.whole;   // those no label is matched to yet: one lot's packets can carry two lot numbers
    }
    const all = seen.map(p => {
      const ids = new Set([...varieties.filter(v => sameProduct(v.sku, SL.supplierOf(v), p)).map(v => v.id), ...lots.filter(l => sameProduct(l.productCode, l.supplier, p)).map(l => l.key.slice(2))].filter(id => byName.has(id)));
      const out = { ...p, variety: ids.size === 1 ? byName.get([...ids][0]) : null, size: 0, ask: false, does: [], takes: 0, open: false, why: '', left: 0 };
      if (!out.variety) return { ...out, why: 'product' };
      if (lots.some(l => l.unit === 'g' && l.quantity > 0 && like(l, out) && (codeText(l.productCode) === p.code || (p.lot && codeText(l.lotNumber) === p.lot)))) return { ...out, why: 'grams' };
      const known = seeds.filter(l => like(l, out) && codeText(l.productCode) === p.code && l.packSize > 0).map(l => SL.packetOf(inventory, l).size).find(n => Number.isInteger(n) && n > 0);
      out.size = (sizes.has(p.code) ? sizes.get(p.code) : known) || 0;
      out.ask = !out.size && !sizes.has(p.code);
      out.why = !out.size && !out.ask ? 'out' : '';
      out.left = out.size ? p.n : 0;
      return out;
    });
    const fits = (x, p) => like(x.lot, p) && (x.code === p.code || ((!x.code || x.code === p.base) && x.packet.size === p.size));
    for (const p of all) if (p.size) p.open = [...shelf, ...past].some(x => !x.waits && (x.past || x.whole < x.packs) && fits(x, p) && (!p.lot || !x.number || x.number === p.lot));
    // a lot of this very number first, for every packet, before one the list has no number for: that one may be another's.
    // And a packet that is taken in before one left out, which would hold on to the lot or the order that has come
    const turns = [...all].sort((a, b) => (a.open !== flip.has(a.id)) - (b.open !== flip.has(b.id)));
    for (const sure of [true, false]) for (const p of turns) {
      if (!p.size) continue;
      const mine = x => x.free > 0 && fits(x, p) && (p.lot ? (sure ? x.number === p.lot : !x.number) : sure === (x.code === p.code));
      for (const x of shelf.filter(mine).sort((a, b) => !!b.mark - !!a.mark || !!a.waits - !!b.waits)) {
        if (p.left <= 0 || (x.mark && more.has(p.id))) continue;
        const n = Math.min(p.left, x.free);
        x.free -= n;
        p.left -= n;
        if (x.mark) p.why = p.why || 'counted';
        else if (x.packet.size !== p.size) {
          p.why = 'unlike';
          continue;
        } else if (x.waits && SL.packetsApart(x.lot) === x.packs) p.does.push({ receive: x.lot.id, n });
        else if (!x.waits && x.whole === x.packs && n === x.packs) p.does.push({ count: x.lot.id });
        else {
          p.why = 'part';
          continue;
        }
        if (!x.mark) p.takes += n;
      }
    }
    for (const p of all) {
      if (p.left > 0) p.does.push({ add: p.left });
      p.takes += p.left;
      if (p.takes) p.why = '';
    }
    return all;
  }
  /**
   * The stock with these packets taken in, each as full as its label says. A lot made here is named after its label, so that two devices
   * that both took in the same packets have one lot between them when they are joined (js/merge.js).
   */
  function take(inventory, packets, ctx) {
    let lib = inventory;
    const rest = new Map();   // of an order that came with two lot numbers, the lot that still waits
    for (const p of packets) for (const step of p.does) {
      if (step.add) {
        const own = `seed_lot_label_${[p.variety.id, p.code, p.lot].join('_').replace(/[^\w]/g, '-')}`;
        let id = own;
        for (let n = 2; lib.lots.some(l => l && l.id === id); n++) id = `${own}_${n}`;
        lib = SL.countAdd(lib, { id, key: `v:${p.variety.id}`, unit: 'seeds', quantity: p.size * step.add, packSize: p.size, packs: step.add, supplier: SL.supplierOf(p.variety), lotNumber: p.lot, productCode: p.code }, { ...ctx, name: p.variety.name });
        continue;
      }
      const id = rest.get(step.receive) || step.receive || step.count;
      if (step.receive) {
        const had = new Set(lib.lots.map(l => l && l.id));
        lib = SL.receiveLot(lib, id, ctx, { packs: step.n, lotNumber: p.lot || undefined });
        const waits = lib.lots.find(l => l && !had.has(l.id));
        if (waits) rest.set(step.receive, waits.id);
      }
      const lot = lib.lots.find(l => l.id === id), packet = SL.packetOf(lib, lot), says = {};
      if (!lot.lotNumber && p.lot) says.lotNumber = p.lot;
      if (codeText(lot.productCode) !== p.code) says.productCode = p.code;   // with its size in it, so the size is not asked again
      if (Object.keys(says).length) lib = SL.updateLot(lib, id, says, 'details', ctx) || lib;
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
  /** The packets' codes in a picture, one to a packet, their corners as shares of its width and height, and as `spots` the corners of every code in it; null where they can't be read on this device. */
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
    const share = at => at.map(([x, y]) => [x / width, y / height]);
    return found && { codes: onePer(found).map(c => ({ text: c.text, at: share(c.at) })), spots: found.map(c => share(c.at)) };
  }

  const api = { read, idOf, baseOf, onePer, gather, match, take, codes, can };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFPacketRead = api;
})(typeof window === 'undefined' ? globalThis : window);
