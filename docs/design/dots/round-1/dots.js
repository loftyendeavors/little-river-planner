/* Dots that count. One dot is one thing: a line to pick, a minute of water, an hour of the day.
 * They lie in rows along a rib, large along its crest and small at its edges, and the rib bends like a hill. */
const Dots = {
  /** n dots in one rib, w by h. Returned from left to right, so that the first k are the ones that are done. */
  rib(n, w, h, { rows = 3, bend = 0.5, turn = 0, most = 21 } = {}) {
    // The middle row is the crest; the rows beside it are set half a step along, so that the dots lie into each other.
    const mid = (rows - 1) / 2, cols = Math.ceil(n / rows), p = Math.min(w / (cols + 0.5), most), wide = p * (cols + 0.5), size = i => 0.46 - 0.17 * Math.abs(i - mid), y = i => (i - mid) * p * 0.72, A = Math.max(0, (h - (rows - 1) * p * 0.72 - p * 0.8) / 2) * bend * 2, out = [];
    for (let k = 0; k < cols && out.length < n; k++) for (const i of [...Array(rows).keys()].sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))) if (out.length < n) { const X = (k + 0.5 + (Math.abs(i - mid) % 2 ? 0.5 : 0)) * p; out.push([X, h / 2 + y(i) + A * Math.sin(X / wide * Math.PI * 1.9 + 0.5 + turn), size(i) * p]); }
    return out;
  },
  draw(list, done, w, h, say, { on = '#cfe9d6', off = 'rgba(255,255,255,.2)' } = {}) {
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${say}" style="display:block;overflow:visible">${list.map(([x, y, r], i) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(i === done ? r - 1 : r).toFixed(2)}" fill="${i < done ? on : off}"${i === done ? ' stroke="#fff" stroke-width="2"' : ''}/>`).join('')}</svg>`;
  },
};
/* On the real pages. */
const Draw = {
  ground: 'radial-gradient(120% 160% at 88% -20%,#4ba878 0,transparent 55%),linear-gradient(160deg,#2a8051,#134a2e 78%)',
  sea: 'radial-gradient(110% 150% at 90% -10%,#3b8390 0,transparent 58%),linear-gradient(160deg,#1c5a68,#0b2f3a 80%)',
  card(inner, w, ground = 'ground') {
    const e = document.createElement('section'); e.className = 'dots-card';
    e.style.cssText = `position:relative;overflow:hidden;border-radius:18px;color:#fff;background:${Draw[ground]};box-shadow:rgba(255,255,255,.25) 0 1px 0 inset,rgba(20,70,44,.28) 0 10px 26px;box-sizing:border-box;width:${w ? w + 'px' : '100%'}`;
    const b = document.createElement('div'); b.style.position = 'relative'; b.innerHTML = inner; e.append(b); return e;
  },
  /** Harvest: how far today's picking has come, one dot for every line of the sheet. */
  picked(done, all, next, w) {
    const wide = w > 700, pad = wide ? 24 : 16, W = wide ? 322 : w - 2 * pad, H = wide ? 84 : 74, list = Dots.rib(all, W, H, { most: 28 });
    const words = `<div><b style="display:block;font:600 ${wide ? 48 : 48}px/1 var(--np-face);letter-spacing:-.03em">${done}<span style="font:400 16px var(--np-face);letter-spacing:0;color:#d5eadb"> of ${all} picked</span></b><span style="display:block;margin-top:6px;font-size:15px;color:#d5eadb">${next}</span></div>`;
    return Draw.card(`<div style="padding:${pad}px;display:flex;gap:16px;${wide ? 'align-items:center;justify-content:space-between' : 'flex-direction:column'}">${words}${Dots.draw(list, done, W, H, `${done} of ${all} picked`)}</div>`, w);
  },
  /** Clocks: what is running, one dot for every minute it was set to. */
  running(zones, w) {
    const wide = w > 700, pad = wide ? 24 : 16, W = wide ? Math.floor((w - 2 * pad - 32) / zones.length) : w - 2 * pad, H = wide ? 74 : 66;
    const one = (z, i) => { const list = Dots.rib(z.of, W, H, { turn: i * 1.9, most: 27 }); return `<div style="width:${W}px"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px"><div><b style="display:block;font:600 30px/1.1 var(--np-face);letter-spacing:-.02em">${z.left} min left</b><span style="font-size:15px;color:#cfe1e6">${z.name}</span></div><button type="button" style="border:0;border-radius:12px;min-height:48px;padding:0 22px;background:#fcfdfa;color:#13241c;font:600 16px var(--np-face)">Stop</button></div>${Dots.draw(list, z.of - z.left, W, H, `${z.of - z.left} of ${z.of} minutes`, { on: '#5fb0e6', off: 'rgba(255,255,255,.2)' })}</div>`; };
    return Draw.card(`<div style="padding:${pad}px;display:flex;${wide ? 'gap:32px' : 'flex-direction:column;gap:24px'}">${zones.map(one).join('')}</div>`, w, 'sea');
  },
  /** Today, a house's last day: a dot an hour, growing up to now. */
  hours(vals, w, h) {
    const lo = Math.min(...vals), hi = Math.max(...vals), n = vals.length, R = Math.min(5.2, w / n * 0.5);
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="The last 24 hours, ${lo}° to ${hi}°" style="display:block;overflow:visible">${vals.map((v, i) => { const k = i / (n - 1), r = 1.1 + (R - 1.1) * k ** 1.5; return `<circle cx="${(R + k * (w - 2 * R)).toFixed(1)}" cy="${(h - R - (v - lo) / (hi - lo || 1) * (h - 2 * R)).toFixed(1)}" r="${r.toFixed(2)}" fill="${i === n - 1 ? '#13241c' : `color-mix(in srgb,#1f6b41 ${Math.round(30 + 70 * k)}%,#a9d3b5)`}"/>`; }).join('')}</svg>`;
  },
  /** Houses, outside: the sun on its way, in rings of dots, over the ground. */
  sun(w, h, up, down, now) {
    const ground = h * 0.7, X = t => 14 + (t - up) / (down - up) * (w - 28), Y = t => ground - Math.sin(Math.PI * (t - up) / (down - up)) * (ground - 22), sx = X(now), sy = Y(now), id = 's' + Math.round(w * 7 + now * 100);
    let rings = '';
    for (let k = 0; k < 26; k++) { const R = 17 + k * 9.2, r = Math.max(0.7, 2.7 - k * 0.1), n = Math.round(2 * Math.PI * R / 8.6); for (let i = 0; i < n; i++) { const a = (i + (k % 2) / 2) / n * 2 * Math.PI, x = sx + R * Math.cos(a), y = sy + R * Math.sin(a); if (x > -4 && x < w + 4 && y > -4 && y < ground) rings += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" opacity="${Math.max(0.12, 0.8 - k * 0.045).toFixed(2)}"/>`; } }
    const arc = (a, b) => { let d = ''; for (let i = 0; i <= 40; i++) { const t = a + (b - a) * i / 40; d += (i ? 'L' : 'M') + X(t).toFixed(1) + ' ' + Y(t).toFixed(1); } return d; };
    // the bay: rows of dots, closer and smaller toward the horizon, brighter under the sun
    let sea = ''; for (let k = 0; k < 7; k++) { const y = ground + 5 + k * k * 0.85 + k * 2.2, r = 0.7 + k * 0.32, step = 5.4 + k * 2.1; for (let x = (k % 2) * step / 2; x < w + step; x += step) sea += `<circle cx="${x.toFixed(1)}" cy="${(y + (0.5 + k * 0.45) * Math.sin(x / (16 + k * 5) + k * 1.3)).toFixed(1)}" r="${r.toFixed(2)}" opacity="${(0.24 + 0.66 * Math.exp(-(((x - sx) / (20 + k * 7)) ** 2))).toFixed(2)}"/>`; }
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="The sun's way today" style="display:block;border-radius:12px"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f6675"/><stop offset="1" stop-color="#4f97a0"/></linearGradient><linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c7480"/><stop offset="1" stop-color="#0d3a47"/></linearGradient></defs><rect width="${w}" height="${ground}" fill="url(#${id})"/><g fill="#eef5e6">${rings}</g><path d="${arc(up, down)}" fill="none" stroke="#fff" stroke-opacity=".42" stroke-width="2"/><path d="${arc(up, now)}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><rect y="${ground}" width="${w}" height="${h - ground}" fill="url(#${id}b)"/><g fill="#dcefe9">${sea}</g><circle cx="${sx}" cy="${sy}" r="10" fill="#f8f9f4"/></svg>`;
  },
};
