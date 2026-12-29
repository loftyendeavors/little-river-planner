/* Round 4: Harvest in the pillars of This week's water, green instead of blue. A pillar is a bed; what is green is to pick. */
const el = (html, css = '') => { const d = document.createElement('div'); d.innerHTML = html; if (css) d.style.cssText = css; return d; };
const STYLE = `
.r4{box-sizing:border-box;height:100%;display:flex;flex-direction:column;padding:20px 18px 18px;border-radius:18px;background:linear-gradient(180deg,#fff,#f8faf6)}
.r4 h3{margin:0;font:600 20px/26px var(--np-face);letter-spacing:-.01em}.r4>p{margin:1px 0 16px;font:400 15px/20px var(--np-face);color:#4d5f55}
.r4-in{flex:1;min-height:0;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:14px}
.r4-bed{display:flex;flex-direction:column;min-width:0;text-align:center}.r4-bed>div{flex:1;min-height:0;position:relative}.r4-bed svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.r4-bed strong{position:absolute;left:0;right:0;font:600 20px/24px var(--np-face);letter-spacing:-.01em;color:#13241c}
.r4-bed b{margin-top:10px;font:600 16px/22px var(--np-face)}.r4-bed small{font:400 14px/19px var(--np-face);color:#4d5f55}
.r4-bed .r4-who{font-size:13px;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:0 -7px}
.r4[data-wide]{padding:28px 32px 26px;background:none}.r4[data-wide] .r4-in{gap:28px}.r4[data-wide] .r4-bed strong{font-size:30px;line-height:34px}.r4[data-wide] .r4-bed b{font-size:20px;line-height:26px;margin-top:14px}.r4[data-wide] .r4-bed small{font-size:15px;line-height:21px}
.r4-mini{display:flex;align-items:center;gap:8px;justify-content:flex-end}
`;
const R4 = {
  style() { const s = document.createElement('style'); s.textContent = STYLE; document.head.append(s); },
  /** One bed standing, its near end at the foot, green as far as it is to be picked. */
  pillar(w, h, share, uid, r = 14, a = 5) {
    const y = h * (1 - share), wave = share >= 1 ? `M0 0H${w}` : `M0 ${y + a}C${w * 0.28} ${y - a * 1.6} ${w * 0.42} ${y - a * 0.6} ${w * 0.56} ${y + a * 0.5}S${w * 0.86} ${y + a * 1.3} ${w} ${y - a * 0.4}`;
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><defs><clipPath id="${uid}c"><rect width="${w}" height="${h}" rx="${r}"/></clipPath><linearGradient id="${uid}g" gradientUnits="userSpaceOnUse" x1="0" y1="${y}" x2="0" y2="${Math.max(h, y + 90)}"><stop offset="0" stop-color="#4faf73"/><stop offset="1" stop-color="#14532f"/></linearGradient></defs><g clip-path="url(#${uid}c)"><rect width="${w}" height="${h}" fill="#e8efe9"/><path d="${wave}V${h}H0Z" fill="url(#${uid}g)"/></g></svg>`;
  },
  beds(list, w, h, wide) {
    const pad = wide ? 64 : 36, gap = wide ? 28 : 14, W = (w - pad - gap * (list.length - 1)) / list.length, H = h - (wide ? 208 : 177);
    return el(`<section class="r4"${wide ? ' data-wide' : ''} aria-label="Pick the green part"><h3>Pick the green part</h3><p>Both rows, from the near end</p><div class="r4-in">${list.map((x, i) => { const s = x.ft / x.feet; return `<div class="r4-bed"><div>${R4.pillar(W, H, s, 'r' + i)}<strong style="bottom:calc(${s * 100}% + 10px)">${x.pct}%</strong></div><b>Bed ${x.bed}</b><small>${x.ft} ft</small><small>${x.n} heads</small><small class="r4-who">${wide ? `${x.name}, ${x.until}` : x.name}</small></div>`; }).join('')}</div></section>`).firstChild;
  },
  mini(pct, i) { return `<span style="position:relative;width:14px;height:44px;flex:0 0 14px">${R4.pillar(14, 44, pct / 100, 'm' + i, 5, 1.6).replace('<svg', '<svg width="14" height="44"')}</span>`; },
};
