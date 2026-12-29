/* Round 6: three finished ways to show how much of a bed to cut. icons: every head in its row. shapes: the bed as one bar. garden: the whole garden from above. */
const el = (html, css = '') => { const d = document.createElement('div'); d.innerHTML = html; if (css) d.style.cssText = css; return d; };
const STYLE = `
.r6{box-sizing:border-box;height:100%;display:flex;flex-direction:column;padding:16px;border-radius:18px;background:#fcfdfa;color:#13241c}
.r6 h3{margin:0 0 10px;font:600 20px/26px var(--np-face);letter-spacing:-.01em}
.r6-in{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:space-between;gap:8px}
.r6-bed{display:grid;grid-template-columns:1fr auto;align-items:end;row-gap:5px}
.r6-bed b{font:600 16px/22px var(--np-face)}.r6-bed b small{font:400 15px/22px var(--np-face);color:#4d5f55;margin-left:6px}
.r6-bed strong{font:600 20px/24px var(--np-face);letter-spacing:-.015em}
.r6-bed svg{grid-column:1/-1;display:block;width:100%;overflow:visible}
.r6-foot{grid-column:1/-1;display:flex;justify-content:space-between;font:400 13px/18px var(--np-face);color:#4d5f55}.r6-foot b{font:600 13px/18px var(--np-face);color:#17573a}
.r6-end{font:600 16px/32px var(--np-face)}.r6-end strong{display:inline-block;min-width:84px;text-align:right}
.r6[data-wide]{padding:20px 32px 22px;background:none}
.r6[data-wide] .r6-bed strong{font-size:30px;line-height:30px}.r6[data-wide] .r6-bed b{font-size:20px;line-height:28px}
.r6 text{font-family:var(--np-face)}
.r6-plan{flex:1;min-height:0}
.r6-keys{display:grid;gap:0;margin-top:12px}.r6-keys p{margin:0;display:grid;grid-template-columns:46px 1fr auto;align-items:baseline;padding:7px 0;border-top:1px solid #dfe8e0;font:400 15px/20px var(--np-face);color:#4d5f55}.r6-keys b{font-weight:600;color:#13241c;font-size:16px}
.r6-tile{display:grid;place-items:center;width:100%;height:100%;border-radius:8px;background:#e1eedd}
`;
const R6 = {
  style() { const s = document.createElement('style'); s.textContent = STYLE; document.head.append(s); document.body.append(el(`<svg width="0" height="0" style="position:absolute">${CROPS.names.map(n => `<symbol id="crop-${n}" viewBox="0 0 64 64">${CROPS.D[n]()}</symbol>`).join('')}</svg>`)); },
  card: (wide, title, body) => el(`<section class="r6"${wide ? ' data-wide' : ''}><h3>${title}</h3>${body}</section>`).firstChild,
  /** A bed's words round its drawing. */
  lines: (list, wide, draw) => `<div class="r6-in">${list.map((x, i) => wide ? `<div class="r6-bed"><b>Bed ${x.bed}<small>${x.name}, ${x.until}</small></b><span class="r6-end">First ${x.ft} ft, ${x.n} heads<strong>${x.pct}%</strong></span>${draw(x, i)}</div>` : `<div class="r6-bed"><b>Bed ${x.bed}<small>${x.name}</small></b><strong>${x.pct}%</strong>${draw(x, i)}<div class="r6-foot"><b>First ${x.ft} ft, ${x.n} heads</b><span>${x.until}</span></div></div>`).join('')}</div>`,
  /** Every head an icon in its row, in full color as far as it is to be cut. On a phone one icon stands for two feet of row. */
  icons(list, w, h, wide, crop = 'lettuce') {
    const W = w - (wide ? 64 : 32), per = wide ? 1 : 2;
    return R6.card(wide, 'Cut the heads in color', R6.lines(list, wide, (x, i) => {
      const n = Math.ceil(x.feet / per), room = (h - (wide ? 76 : 70)) / list.length - 8 - (wide ? 40 : 52), step = W / n, H = Math.min(room, step * x.rows + (wide ? 8 : 4)), z = Math.min(step * .94, H / x.rows * .94), cut = Math.max(1, Math.round(x.ft / per + .01)) * step;
      let heads = ''; for (let r = 0; r < x.rows; r++) for (let k = 0; k < n; k++) heads += `<use href="#crop-${crop}" x="${((k + .5) * step - z / 2).toFixed(1)}" y="${(H * (r + .5) / x.rows - z / 2).toFixed(1)}" width="${z.toFixed(1)}" height="${z.toFixed(1)}"/>`;
      return `<svg viewBox="0 0 ${W} ${H}" height="${H}"><defs><clipPath id="i${i}a"><path d="M10 0H${cut - 1.5}V${H}H10A10 10 0 0 1 0 ${H - 10}V10A10 10 0 0 1 10 0Z"/></clipPath><clipPath id="i${i}b"><path d="M${cut + 1.5} 0H${W - 10}A10 10 0 0 1 ${W} 10V${H - 10}A10 10 0 0 1 ${W - 10} ${H}H${cut + 1.5}Z"/></clipPath></defs><g clip-path="url(#i${i}a)"><rect width="${W}" height="${H}" fill="#c3e0bf"/>${heads}</g><g clip-path="url(#i${i}b)"><rect width="${W}" height="${H}" fill="#edf2ea"/><g opacity=".2">${heads}</g></g></svg>`;
    }));
  },
  /** The bed as one solid bar with its length under it: deep green as far as it is to be cut, and a stake where to stop. */
  shapes(list, w, h, wide) {
    const W = w - (wide ? 64 : 32), H = wide ? 40 : 30;
    return R6.card(wide, 'Cut the green, stop at the stake', `<div class="r6-in">${list.map((x, i) => { const cut = x.ft / x.feet * W, F = x.feet, y = 28, end = cut > W * .8;
      const ticks = [0, 5, 10, 15, 20, 25].filter(t => t <= F).map(t => { const X = t / F * W; return `<text x="${X}" y="${y + H + 17}" font-size="13" fill="#4d5f55" text-anchor="${t === 0 ? 'start' : t === F ? 'end' : 'middle'}">${t === F ? t + ' ft' : t}</text>`; }).join('');
      const flag = `${x.ft} ft`, fw = 14 + flag.length * 8.2;
      return `<div class="r6-bed"><b>Bed ${x.bed}<small>${x.name}${wide ? ', ' + x.until : ''}</small></b><strong>${x.pct}%</strong><svg${wide ? ' style="margin-top:-6px"' : ''} viewBox="0 0 ${W} ${y + H + 20}" height="${y + H + 20}"><rect y="${y}" width="${W}" height="${H}" rx="9" fill="#dde8dc"/><path d="M9 ${y}H${cut}V${y + H}H9A9 9 0 0 1 0 ${y + H - 9}V${y + 9}A9 9 0 0 1 9 ${y}Z" fill="#1f6b41"/>${cut > (wide ? 100 : 84) ? `<text x="${wide ? 16 : 12}" y="${y + H / 2 + 5.5}" font-size="${wide ? 20 : 16}" font-weight="600" fill="#fff">${x.n} heads</text>` : `<text x="${cut + 14}" y="${y + H / 2 + 5.5}" font-size="${wide ? 20 : 16}" font-weight="600" fill="#17573a">${x.n} heads</text>`}<path d="M${cut} 2V${y + H + 4}" stroke="#13241c" stroke-width="3" stroke-linecap="round"/><path d="M${cut} 1h${fw}l-5 10.5 5 10.5h${-fw}Z" fill="#e2b23c"/><text x="${cut + 9}" y="16.5" font-size="14" font-weight="600" fill="#13241c">${flag}</text>${wide ? '' : `<text x="${W}" y="16" font-size="13" fill="#4d5f55" text-anchor="end">${x.until}</text>`}${ticks}</svg></div>`; }).join('')}</div>`);
  },
  /** The whole garden from above, a bed a column: those to cut from wide, green from the end you start at, the others pale and thin. */
  garden(list, w, h, wide, count, crop = 'lettuce') {
    const W = w - (wide ? 64 : 32), beds = [...new Set(list.map(x => x.bed))], keys = wide ? 0 : 38 * list.length + 12, H = h - (wide ? 72 : 68) - keys, gap = wide ? 8 : 5, thin = wide ? 34 : 15, big = (W - gap * (count - 1) - thin * (count - beds.length)) / beds.length;
    let X = 0, out = '', top = wide ? 34 : 24; const tall = H - top;
    for (let n = 1; n <= count; n++) { const mine = list.filter(x => x.bed === n), on = mine.length, bw = on ? big : thin;
      out += `<text x="${X + bw / 2}" y="${wide ? 20 : 15}" text-anchor="middle" font-size="${on ? (wide ? 20 : 16) : 13}" font-weight="${on ? 600 : 400}" fill="${on ? '#13241c' : '#4d5f55'}">${n}</text>`;
      if (!on) out += `<rect x="${X}" y="${top}" width="${bw}" height="${tall}" rx="${wide ? 9 : 6}" fill="#e3ebe1"/>`;
      else { const each = (tall - 8 * (on - 1)) / on; mine.forEach((x, i) => { const y = top + i * (each + 8), c = Math.max(wide ? 44 : 34, each * x.ft / x.feet), R = 10, full = `M${X + R} ${y}H${X + bw - R}A${R} ${R} 0 0 1 ${X + bw} ${y + R}`;
        const z = wide ? 34 : 0, cx = X + bw / 2;
        out += `<rect x="${X}" y="${y}" width="${bw}" height="${each}" rx="${R}" fill="#cfe3cd"/><path d="${full}V${y + c}H${X}V${y + R}A${R} ${R} 0 0 1 ${X + R} ${y}Z" fill="#1f6b41"/><rect x="${X}" y="${y + c}" width="${bw}" height="3" fill="#fcfdfa"/><text x="${wide ? X + 16 : cx}" y="${y + (wide ? 34 : 24)}" ${wide ? '' : 'text-anchor="middle"'} font-size="${wide ? 30 : 16}" font-weight="600" letter-spacing="-.3" fill="#fff">${x.pct}%</text>${wide ? `<text x="${X + 16}" y="${y + c + 27}" font-size="16" font-weight="600" fill="#13241c">${x.ft} ft, ${x.n} heads</text><text x="${X + 16}" y="${y + c + 47}" font-size="15" fill="#1c3a2a">${x.name}</text><text x="${X + 16}" y="${y + c + 66}" font-size="15" fill="#1c3a2a">${x.until}</text>` : `<text x="${cx}" y="${y + c + 22}" text-anchor="middle" font-size="16" font-weight="600" fill="#13241c">${x.ft} ft</text>`}`; }); }
      X += bw + gap; }
    return R6.card(wide, 'Cut the green end of each bed', `<svg class="r6-plan" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="flex:none;display:block;overflow:visible">${out}</svg>${wide ? '' : `<div class="r6-keys">${list.map(x => `<p><b>${x.bed}</b><span>${x.name}, ${x.until}</span><b>${x.n} heads</b></p>`).join('')}</div>`}`);
  },
};
