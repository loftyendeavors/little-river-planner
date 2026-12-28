window.read20 = async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), days = [...document.querySelectorAll('#tkDays button')].map(b => b.dataset.day), out = [], on = document.querySelector('#tkDays [aria-pressed="true"]').dataset.day;
  for (const d of days) {
    const b = document.querySelector(`#tkDays [data-day="${d}"]`), words = b.querySelector('small').textContent; b.click(); await wait(250);
    const names = [...document.querySelectorAll('.np-do[data-due]')].filter(r => r.dataset.due === d && r.dataset.state !== 'done').map(r => r.querySelector('.np-do-name b, b')?.textContent || '');
    const pics = [...new Set([...document.querySelectorAll('.np-do[data-due]')].filter(r => r.dataset.due === d).map(r => r.querySelector('img')?.src).filter(Boolean))].slice(0, 3);
    out.push({ d, words, names, pics, folds: [...document.querySelectorAll('.np-sums button')].map(x => x.textContent) });
  }
  document.querySelector(`#tkDays [data-day="${on}"]`).click(); await wait(300);
  return out;
};
window.draw20 = (days, over, onDay, pics = {}) => {
  const box = document.querySelector('#tkDays');
  box.replaceChildren(...days.map(x => { const b = document.createElement('button'); b.className = 'wk'; const d = new Date(x.d + 'T12:00'), on = x.d === onDay; if (on) b.dataset.on = ''; else if (x.quiet) b.dataset.quiet = ''; if (x.now) b.dataset.now = ''; if (x.d === over) b.dataset.over = '';
    b.innerHTML = `<span class="dt"><strong>${d.getDate()}</strong><em>${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()]}</em></span><span class="ph">${(pics[x.d] || []).map(s => `<img src="${s}" alt="">`).join('')}</span><span class="jb">${x.lines.map(([n, w, c]) => `<span class="${c || ''}">${n ? `<b>${n}</b> ` : ''}${w}</span>`).join(', ')}</span>${on ? '<svg class="hl" viewBox="0 0 240 60" preserveAspectRatio="none"><path d="M0 44C40 26 78 22 122 34s78 6 118-14v40H0z" fill="#fff" opacity=".13"/><path d="M0 56C50 40 96 40 140 48s66 0 100-16v28H0z" fill="#0c3a22" opacity=".3"/></svg>' : ''}`; return b; }));
};
