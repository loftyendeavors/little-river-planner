/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the Forecast page (the view still called 'harvest' inside the planner).
 *
 * What the plan is expected to give, by day, week or month: vegetables, microgreen trays and flower
 * stems, a row to a crop, in amounts or in dollars, with each week's total and the season's. The shade
 * of a cell says how much against that crop's own best period; the number is written in it. It opens
 * on "Whole season", every week of the season fitted to the screen. A list for one stretch can be
 * copied, printed or downloaded to send to a chef.
 *
 * The page stands in the frame (DESIGN.md, rule 1): its title with "?" beside it, one line of figures,
 * its own controls, then the table. What its paragraphs said is behind "?".
 *
 * Every figure is the forecast's own (js/forecast.js), kept for the plan's engine: nothing here is worked
 * out afresh when the page draws again, and a change to the plan makes a new engine and a new forecast.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, F = root.LRFForecast;
  const { h, s: svg, clear, num, day } = UI;
  const $ = UI.$;
  let dollarFormat = null;   // made once, at the first figure (as num, js/ui.js): never as the script loads
  const money = n => (dollarFormat || (dollarFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }))).format(Number(n || 0));
  let dirty = true, grain = 'week', group = 'all', query = '', series = 'days';   // series: what there is to sell ('days'), or what is picked ('picked')
  // measure: amounts, or dollars (what there is to sell, at each crop's own price). fit: the whole season's weeks fitted to the screen,
  // which is how the page opens (his word, Dec 17).
  let measure = 'amounts', fit = true;
  // the order of the crops under each heading: by revenue for the season, highest first or lowest first, or by name (the forecast's own
  // order). Revenue in Amounts too: pounds, bunches and heads cannot be ranked against each other, revenue can (his word, Nov 20)
  let order = 'name';
  const ORDERS = ['high', 'low', 'name'];
  const ORDER_SAYS = { high: 'Highest revenue first', low: 'Lowest revenue first', name: 'A to Z' };
  /** One heading's crops in the order chosen; ties, and the order by name, keep the forecast's own order. */
  const ordered = part => (order === 'name' ? part : part.map((r, k) => [r, k]).sort((a, b) => (order === 'high' ? b[0].worth - a[0].worth : a[0].worth - b[0].worth) || a[1] - b[1]).map(x => x[0]));
  const dollars = () => measure === 'dollars';
  const S = () => root.LRFSuccession;
  const seriesOf = (m, x) => (dollars() ? x.value : series === 'picked' && m.keeps ? x.picked : x.days);
  // Stock picked before Jan 1 and still to sell in the year (js/forecast.js, `carried`) stands on a line of its own under its crop, so
  // the crop's line is the year's own harvest. On Picked there is none of it: nothing of it is picked in the year.
  const carries = (m, x) => !!x && x.carriedTotal > 1e-9 && !(series === 'picked' && m.keeps && !dollars());
  const carriedOf = x => (dollars() ? x.carriedValue : x.carried);
  /** A crop's or a variety's line without what was carried in (the line under it has that). */
  const ownOf = (m, x) => { const all = seriesOf(m, x); if (!carries(m, x)) return all; const c = carriedOf(x); return all.map((v, i) => v - c[i]); };
  const opened = new Set();

  // Whom it is grown for. Every planting is counted until one is marked for personal use; from then on the page can show
  // everything, what is grown to sell, or what is for the farm's own table. The list that is sent is always the commercial one.
  let use = 'all';
  const USES = [['all', 'Everything'], ['commercial', 'Commercial'], ['personal', 'Personal use']];
  /** The forecast of the open plan: every planting, or (which: 'commercial' | 'personal') one kind only. Kept with the plan's engine. */
  function model(which) {
    const eng = App.seenEngine(), key = which === 'commercial' || which === 'personal' ? which : 'all', all = F.kept(eng, { year: App.planYear() });
    return key === 'all' || !all.personal ? all : F.kept(eng, { year: App.planYear(), use: key });   // nothing marked: the three are one
  }
  /** The forecast the page is showing. */
  const shownModel = () => model(model().personal ? use : 'all');
  const todayIndex = m => {
    const idx = m.index(App.state.date);
    return Number.isFinite(idx) ? Math.max(0, Math.min(m.days - 1, idx)) : 0;
  };
  /** The week the planning date is in, as a column. */
  const thisWeek = m => { const i = todayIndex(m); return F.periods(m, 'week', i, i).find(c => c.i0 <= i && c.i1 >= i) || F.periods(m, 'week', i, i)[0]; };
  /** What of the planning date the table shows: the week it is in (the week named, the column marked, and outside the season the
   *  columns' end, which is that whole week), its month (the column marked by the month), and by the day the day itself. Two dates
   *  with one key draw the same table. */
  let drawnFor = '', drawnSync = '';
  const dayKey = () => { if (!App.state.ready) return ''; const m = shownModel(), d = App.state.date; return [thisWeek(m).key, d.getFullYear(), d.getMonth(), grain === 'day' ? todayIndex(m) : ''].join('|'); };
  const colTitle = c => grain === 'month' ? `${UI.MONTHS[c.start.getMonth()]}` : c.i0 === c.i1 ? UI.dayLong(c.start).replace(/, \d{4}$/, '') : `week of ${day(c.start)}`;
  /** An amount in a cell. A thing counted (heads, stems, trays) is a whole number by the week and the month, rounded down as the list
   *  to send rounds it; under one, and by the day, it keeps its decimal, so that a small picking is not an empty cell. */
  const qty = (n, unit) => { const v = F.shown(n), whole = unit && grain !== 'day' && F.counted(unit) && v >= 1 ? F.sendShown(n, unit) : v; return whole ? num(whole, whole < 10 ? 1 : 0) : ''; };
  /** A week's dollars in a cell: whole dollars, and nothing under one. */
  const cash = n => (n >= 1 ? money(n) : '');
  /**
   * In the whole season fitted to the screen a column is narrow: a thousand and more is written "1.2k", rounded down from the figure
   * itself (never from the figure already rounded to a dollar); below that the cell's own words, dollars without "$".
   */
  const tight = (text, n) => { if (!text) return ''; if (!(n >= 1000)) return String(text).replace('$', ''); return n >= 10000 ? `${Math.floor(n / 1000 + 1e-9)}k` : `${Math.floor(n / 100 + 1e-9) / 10}k`; };

  // ── things that leave the page ──
  function download(name, text, type) {
    try {
      const url = URL.createObjectURL(new Blob([text], { type })), a = h('a', { href: url, download: name });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      UI.toast(`${name} downloaded.`);
    } catch (_) { UI.toast('Downloads are not available in this view. Copy the list instead.'); }
  }
  async function copy(text, box) {
    try { await navigator.clipboard.writeText(text); UI.toast('Copied. Paste it into an email or a text.'); return; } catch (_) { /* fall through to fallback copy */ }
    let done = false;
    const area = h('textarea', { readOnly: true, 'aria-hidden': 'true', tabindex: -1, style: { position: 'fixed', left: '-9999px', top: '0', opacity: '0' } });
    area.value = text;
    document.body.append(area);
    area.select();
    try { done = document.execCommand('copy'); } catch (_) { done = false; }
    area.remove();
    if (!done && box) {
      const range = document.createRange();
      range.selectNodeContents(box);
      const sel = root.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    UI.toast(done ? 'Copied. Paste it into an email or a text.' : 'The list is selected: press Ctrl+C (or Cmd+C) to copy it.');
  }
  function print(text) {
    let sheet = $('printSheet');
    if (!sheet) { sheet = h('div', { id: 'printSheet' }); document.body.append(sheet); }
    sheet.textContent = text;
    document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); root.removeEventListener('afterprint', done); };
    root.addEventListener('afterprint', done);
    try { root.print(); } catch (_) { UI.toast('Printing is not available in this view. Copy the list instead.'); }
    setTimeout(done, 1500);
  }
  // Inside another page's frame (the Claude page) a download or a print is refused without a word, so those buttons are not offered there.
  const framed = (() => { try { return root.self !== root.top; } catch (_) { return true; } })();
  const chefOwner = () => !framed && App.syncInfo().configured && !App.friendsFarm() && (!root.LRFChefLinks || root.LRFChefLinks.owner());
  const chefReady = () => chefOwner() && !!App.sync()?.chefOrigin?.() && (!root.LRFChefLinks || root.LRFChefLinks.available());
  // #990: a second window of the owner's farm has no chefOrigin while held, so keep the buttons there so its message can be read.
  const chefShown = () => chefReady() || (chefOwner() && !!App.windowState());
  const syncKey = () => [chefShown(), chefReady(), !!(root.LRFOrders && root.LRFOrders.enabled(App))].join('|');
  /** In the list that goes to a chef, plantings with no real variety take the crop's name instead of "No variety chosen". */
  function sendModel(eng, m) {
    const real = v => !!v.id && !!eng.variety(v.id)?.name?.trim();
    return {
      ...m,
      rows: m.rows.map(row => {
        if (!row.varieties.some(real)) return { ...row, varieties: [] };
        const plain = row.varieties.filter(v => !real(v)).length === 1;
        return {
          ...row,
          varieties: row.varieties.map(v => (real(v) ? v : { ...v, ...(plain ? { id: '' } : {}), name: row.name })),
        };
      }),
    };
  }
  /** Seed-library notes and description for one variety, deduplicated when identical. */
  function varietyNotes(eng, id) {
    if (!id) return [];
    const v = eng.variety(id);
    if (!v) return [];
    const note = String(v.notes || '').trim();
    const desc = String(v.description || '').trim();
    const out = [];
    if (note) out.push(note);
    if (desc && desc !== note) out.push(desc);
    return out;
  }
  /** The list that goes to a chef: pick who it is for and the stretch, look at it, then copy, print or download it. */
  function share() {
    // what is sent is what is for sale: plantings marked for personal use are not in it
    const eng = App.seenEngine();
    const m = model('commercial'), left = model().personal, wk = thisWeek(m), weeks = F.periods(m, 'week'), at = weeks.findIndex(c => c.key === wk.key), s = F.season(m);
    const send = sendModel(eng, m);
    const buyerList = F.buyers(App.state.plan);
    const ranges = [['this', `Week of ${day(wk.start)}`, () => ({ cols: [wk], grain: 'week' })], ['four', 'The next four weeks', () => ({ cols: weeks.slice(at, at + 4), grain: 'week' })],
      ['weeks', 'The whole season, week by week', () => ({ cols: s ? F.periods(m, 'week', s.i0, s.i1) : [], grain: 'week' })], ['months', 'The whole season, month by month', () => ({ cols: s ? F.periods(m, 'month', s.i0, s.i1) : [], grain: 'month' })]];
    const buyerSelect = h('select', { id: 'hvShareFor', dataset: { hook: 'fc-share-for' } },
      h('option', { value: '' }, 'Everyone'),
      buyerList.map((b, i) => h('option', { value: String(i) }, b.name)));
    const seasonOpt = h('option', { value: 'season' }, 'The whole season');
    const rangeOpts = ranges.map(([v, label]) => h('option', { value: v }, label));
    const range = h('select', { id: 'hvShareRange', 'aria-label': 'Which stretch' }, rangeOpts);
    const scopeNote = h('p.dlg-hint', { id: 'hvShareScope', hidden: true, dataset: { hook: 'fc-share-scope' } });
    const kind = h('select', { id: 'hvShareKind', 'aria-label': 'Which kinds' }, h('option', { value: '' }, 'Everything'), F.GROUPS.map(([g, short]) => h('option', { value: g }, `${short} only`)));
    const varieties = h('input', { type: 'checkbox', id: 'hvShareVar' }), prices = h('input', { type: 'checkbox', id: 'hvSharePrice' });
    const sheet = h('div.hv-sheet', { id: 'hvSheet', tabindex: 0 });
    let lastEveryoneRange = 'this';
    let plainText = '';
    const pickedBuyer = () => (buyerSelect.value === '' ? null : buyerList[Number(buyerSelect.value)] || null);
    const isSeasonSheet = () => !!pickedBuyer();
    const current = () => {
      const farm = App.state.plan.settings.farm || 'Farm';
      const buyer = pickedBuyer();
      if (buyer) {
        return {
          season: true,
          buyer,
          options: {
            farm,
            buyer,
            varieties: varieties.checked,
            prices: prices.checked,
            group: kind.value || undefined,
            demand: App.state.plan.lrfNext?.buyerDemand || [],
            customers: App.state.plan.customers || [],
            engine: eng,
          },
        };
      }
      const found = ranges.find(x => x[0] === range.value) || ranges[0];
      const { cols, grain } = found[2]();
      return {
        season: false,
        buyer: null,
        cols,
        options: { farm, grain, varieties: varieties.checked, prices: prices.checked, group: kind.value || undefined },
      };
    };
    const renderSeasonPreview = data => {
      clear(sheet);
      let noteSeq = 0;
      const parts = [
        h('div.hv-sheet-line', data.head),
        h('div.hv-sheet-line', data.subhead),
      ];
      if (!data.sections.length) {
        parts.push(h('div.hv-sheet-sec', 'Nothing forecast.'));
      }
      for (const sec of data.sections) {
        parts.push(h('div.hv-sheet-sec', sec.title));
        for (const item of sec.items) {
          parts.push(h('div.hv-sheet-line', `  ${item.label} ${item.dots} ${item.detail}`));
          for (const v of item.varieties) {
            const notes = varietyNotes(eng, v.id);
            if (notes.length) {
              const noteId = `hvVarNote_${noteSeq++}`;
              const noteBox = h('div.hv-var-note', { id: noteId, hidden: true, dataset: { hook: 'fc-share-var-note', variety: v.id } }, notes.map(t => h('p', t)));
              const btn = h('button.hv-var-btn', {
                type: 'button',
                'aria-expanded': 'false',
                'aria-controls': noteId,
                dataset: { hook: 'fc-share-var', variety: v.id },
                onclick: () => {
                  const open = noteBox.hidden;
                  noteBox.hidden = !open;
                  btn.setAttribute('aria-expanded', String(open));
                },
              }, v.name);
              parts.push(h('div.hv-sheet-line', '    ', btn, ` ${v.dots} ${v.detail}`));
              parts.push(noteBox);
            } else {
              parts.push(h('div.hv-sheet-line', `    ${v.name} ${v.dots} ${v.detail}`));
            }
          }
        }
      }
      if (data.requests.length) {
        parts.push(h('div.hv-sheet-sec', 'What you have asked for'));
        for (const req of data.requests) {
          parts.push(h('div.hv-sheet-line', { dataset: { hook: 'fc-share-req', product: req.product } }, `  ${req.line}`));
        }
      }
      UI.add(sheet, parts);
    };
    // Link activation is always explicit and only for the selected account.
    const chef = h('div.hv-opts', { hidden: true });
    const drawChef = () => {
      const buyer = pickedBuyer();
      const links = root.LRFChefLinks;
      clear(chef);
      chef.hidden = !chefReady() || !isSeasonSheet() || !links?.eligible(buyer);
      if (chef.hidden) return;
      const action = h('button.btn', { type: 'button', dataset: { hook: 'fc-share-chef' } }, 'Chef link');
      const note = h('span.dlg-hint', { role: 'status' });
      const busy = async (fn, button = action) => {
        button.disabled = true;
        try {
          await fn();
        } catch (_) {
          note.textContent = button === action
            ? 'Check Cloud sync, the restaurant’s share and the crop prices. Then try again.'
            : 'Withdrawal failed. The link may still work. Check your connection to this farm and try again.';
        } finally {
          button.disabled = false;
        }
      };
      const ready = link => {
        if (pickedBuyer() !== buyer || !action.isConnected) return;
        const field = h('input', { type: 'text', readOnly: true, value: link.url, 'aria-label': 'Private chef link' });
        field.onclick = () => field.select();
        action.textContent = 'Copy chef link';
        action.onclick = () => busy(async () => {
          try {
            await navigator.clipboard.writeText(link.url);
            note.textContent = 'Link copied.';
          } catch (_) {
            field.focus();
            field.select();
            note.textContent = 'Copy the selected link.';
          }
        });
        const withdraw = h('button.btn', { type: 'button' }, 'Withdraw');
        withdraw.onclick = () => {
          if (!root.confirm('Stop sharing this harvest with ' + buyer.name + '? The old link will stop working.')) return;
          busy(async () => {
            await link.withdraw();
            drawChef();
            if (!chef.hidden) UI.add(chef, [h('span.dlg-hint', { role: 'status' }, 'Link withdrawn.')]);
          }, withdraw);
        };
        clear(chef);
        UI.add(chef, [field, action, withdraw, note]);
        note.textContent = (link.setup && link.setup.mode !== 'live' ? 'Season planning' : 'Live harvest') + ' · Share only with ' + buyer.name + '.';
      };
      action.onclick = () => busy(async () => {
        const link = await links.manage(buyer);
        if (link.url) return ready(link);
        note.textContent = 'Anyone with the link can see the food harvest, prices and share for ' + buyer.name + ' as the plan changes.';
        action.textContent = 'Create chef link';
        action.onclick = () => busy(async () => ready(await link.create()));
      });
      UI.add(chef, [action, note]);
    };
    const draw = () => {
      drawChef();
      const state = current();
      if (state.season) {
        const data = F.seasonSheet(send, state.options);
        plainText = F.seasonText(send, state.options);
        renderSeasonPreview(data);
      } else {
        plainText = F.text(send, state.cols, state.options);
        clear(sheet);
        sheet.textContent = plainText;
      }
    };
    const syncRange = () => {
      const buyer = pickedBuyer();
      if (buyer) {
        if (!seasonOpt.parentNode) {
          lastEveryoneRange = ranges.some(([v]) => v === range.value) ? range.value : 'this';
        }
        range.replaceChildren(seasonOpt);
        range.value = 'season';
        range.setAttribute('aria-describedby', 'hvShareScope');
        scopeNote.textContent = `Season sheet for ${buyer.name}. Choose Everyone for a farm-wide week-by-week or month-by-month list.`;
        scopeNote.hidden = false;
      } else {
        range.replaceChildren(...rangeOpts);
        range.value = ranges.some(([v]) => v === lastEveryoneRange) ? lastEveryoneRange : 'this';
        range.removeAttribute('aria-describedby');
        scopeNote.textContent = '';
        scopeNote.hidden = true;
      }
    };
    buyerSelect.addEventListener('change', () => {
      syncRange();
      draw();
    });
    range.addEventListener('change', () => {
      if (pickedBuyer()) {
        syncRange();
      } else {
        lastEveryoneRange = range.value;
      }
      draw();
    });
    for (const el of [kind, varieties, prices]) el.addEventListener('change', draw);
    const close = () => { dialog.close(); dialog.remove(); };
    const slug = s0 => String(s0 || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'farm';
    const downloadCsv = () => {
      const state = current();
      if (state.season) {
        const name = `${slug(state.options.farm)}-${slug(state.buyer.name)}-season-${m.year}.csv`;
        download(name, F.seasonCsv(send, state.options), 'text/csv');
      } else {
        const name = `${slug(state.options.farm)}-availability-${m.year}.csv`;
        download(name, F.csv(send, state.cols, state.options), 'text/csv');
      }
    };
    const dialog = h('dialog.dialog.wide', { id: 'hvShare', oncancel: e => { e.preventDefault(); close(); } },
      h('h2', 'A list to send'), h('p', 'What the plan expects to have, as plain text for an email or a text message. Quantities are rounded down, never up.'),
      left ? h('p.dlg-hint', { id: 'hvShareOwn' }, `${num(left)} planting${left === 1 ? '' : 's'} marked for personal use ${left === 1 ? 'is' : 'are'} left out of this list.`) : null,
      h('div.hv-opts', h('label', { htmlFor: 'hvShareFor' }, 'For', buyerSelect), range, kind, h('label', varieties, 'Name the varieties'), h('label', prices, 'Show prices')),
      scopeNote,
      chef,
      sheet,
      framed ? h('p.dlg-hint', 'Here the list can be copied. Printing it or downloading a spreadsheet needs the planner opened at its own address.') : null,
      h('div.dialog-actions',
        framed ? null : h('button.btn', { type: 'button', id: 'hvCsv', onclick: downloadCsv }, 'Download spreadsheet'),
        framed ? null : h('button.btn', { type: 'button', id: 'hvPrint', onclick: () => print(plainText) }, 'Print'),
        h('span.grow'),
        h('button.btn', { type: 'button', onclick: close }, 'Close'),
        h('button.btn.primary', { type: 'button', id: 'hvCopy', onclick: () => copy(plainText, isSeasonSheet() ? null : sheet) }, 'Copy')));
    document.body.append(dialog); draw(); dialog.showModal();
  }
  /** A crop the Successions page can plan to a weekly amount. Tray crops follow weekly demand instead. */
  function plannable(row) { const eng = App.state.engine, c = eng.crop(row.cropId); return row.group !== 'micro' && !!root.LRFSuccessions && root.LRFSuccessions.plans(eng, c); }
  /** A forecast cell has a supply and dates. Only the grower can say the sales target for that period. */
  function recordedHarvest() {
    const m = model();
    const weeks = F.periods(m, 'week');
    const eng = App.state.engine;
    const sh = App.shows(eng);
    const entries = App.harvestEntries().filter(x => !x.plantingId || !eng.planting(x.plantingId) || sh.planting(eng.planting(x.plantingId)));
    const firstDay = E.d2s(m.start);
    const lastDay = E.d2s(m.date(m.days - 1));
    const last = entries.filter(x => typeof x.date === 'string' && x.date >= firstDay && x.date <= lastDay && E.validDate(E.s2d(x.date))).map(x => x.date).sort().at(-1);
    const week = h('select', { 'aria-label': 'Harvest comparison week' }, weeks.map(w => h('option', { value: w.key },
      w.i1 - w.i0 === 6 ? 'Week of ' + day(w.start) : UI.span(w.start, w.end) + ' (' + m.year + ')')));
    const curWeek = thisWeek(m);
    const wantKey = last ? E.d2s(F.monday(E.s2d(last))) : (curWeek && curWeek.key);
    const initial = weeks.find(w => w.key === wantKey) || (curWeek && weeks.find(w => w.key === curWeek.key)) || weeks[0];
    if (initial) week.value = initial.key;
    const body = h('div');
    const dialog = h('dialog.dialog.wide', { 'aria-label': 'Recorded harvest' }, h('h2', 'Recorded harvest'), h('label.fld', 'Week', week), body,
      h('div.dialog-actions', h('button.btn', { type: 'button', onclick: () => dialog.close() }, 'Done')));
    function show() {
      const c = weeks.find(w => w.key === week.value) || weeks[0];
      if (!c) {
        clear(body);
        body.append(h('p', 'No harvest entries for this week.'));
        return;
      }
      const groups = new Map();
      for (const x of entries.filter(x => x.date >= E.d2s(c.start) && x.date <= E.d2s(c.end))) {
        const key = JSON.stringify([x.plantingId, x.thing, x.unit]);
        const a = groups.get(key) || { ...x, marketable: 0, culls: 0 };
        a.marketable += x.marketable;
        a.culls += x.culls;
        groups.set(key, a);
      }
      clear(body);
      if (!groups.size) { body.append(h('p', 'No harvest entries for this week.')); return; }
      for (const x of groups.values()) {
        const row = m.rows.find(r => r.cropId === x.cropId && (r.thing || '') === x.thing && r.unit === x.unit);
        const planting = row?.plantings.find(p => p.p.id === x.plantingId);
        const expected = planting ? num(F.share(planting, c.i0, c.i1, true), 2) : 'unavailable';
        body.append(h('p', h('b', x.name + ' · ' + x.space), h('br'), num(x.marketable, 3) + ' marketable · ' + num(x.culls, 3) + ' culls · forecast picking ' + expected + ' (' + x.unit + ')'));
      }
    }
    week.onchange = show;
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    show();
    dialog.showModal();
  }
  function buyerDemand(row, week) {
    return (App.state.plan.lrfNext?.buyerDemand || []).filter(x => x.product === row.key && x.week === week);
  }
  // Orders have one Monday key even across New Year. Add the two calendar slices before rounding a selling unit.
  function weeklySupply(commercial, row, week) {
    const { available, picking } = F.spanSupply(commercial, App.seenEngine(), row.key, week.start, week.end, { use: 'commercial' });
    return { available: F.sendShown(available, row.unit), picking };
  }
  function pickingBalance(picked, target, unit, against) {
    const difference = picked - target;
    return Math.abs(difference) < 1e-9 ? 'matches ' + against :
      num(Math.abs(difference),3) + ' ' + unit + (difference < 0 ? ' below ' : ' above ') + against;
  }
  function openBuyerDemand(initial, initialWeek, chefRequests) {
    const engine = App.state.engine, commercial = model('commercial');
    const weeks = F.periods(commercial, 'week').map(({key}) => {
      const start = E.s2d(key), end = E.addDays(start, 6);
      return { key, start, end, i0:commercial.index(start), i1:commercial.index(end) };
    });
    if (typeof initialWeek === 'string' && !weeks.some(w => w.key === initialWeek)) {
      const extraStart = E.s2d(initialWeek);
      if (E.validDate(extraStart) && E.d2s(extraStart) === initialWeek) {
        const extraEnd = E.addDays(extraStart, 6);
        weeks.push({ key: initialWeek, start: extraStart, end: extraEnd, i0: commercial.index(extraStart), i1: commercial.index(extraEnd) });
        weeks.sort((a, b) => a.key.localeCompare(b.key));
      }
    }
    const products = new Map(commercial.rows.map(r => [r.key, r]));
    const productKey = (cropId, unit, thing) => cropId + '|' + unit + (thing ? '|' + thing : '');
    const commercialHarvest = App.harvestEntries().filter(entry => F.pickUse(engine, entry) === 'commercial');
    for (const crop of engine.crops()) {
      const unit = engine.unitOf(crop);
      const add = (unit, thing, name) => {
        const key = productKey(crop.id, unit, thing);
        if (!products.has(key)) products.set(key, {cropId:crop.id, name, key, unit, thing, group:F.groupOf(crop,unit)});
      };
      add(unit, '', crop.name);
      for (const v of engine.varietiesOf(crop.id)) add(engine.unitOf(crop,v),'',crop.name);
      for (const t of engine.thingsOf(crop.id).filter(t => t.counts)) add(t.unit,t.id,crop.name + ' · ' + t.name);
    }
    // A saved commitment stays reachable when the crop changes unit or its last planting is removed.
    for (const x of App.state.plan.lrfNext?.buyerDemand || []) if (!products.has(x.product)) products.set(x.product, {key:x.product, name:x.name, unit:x.unit, cropId:x.cropId, thing:x.thing});
    // A picking retains the selling unit it was recorded in even if the crop is sold differently now.
    for (const entry of commercialHarvest) {
      const { cropId, thing, unit } = entry, key = productKey(cropId, unit, thing);
      const cropName = engine.crop(cropId)?.name, name = thing && cropName ? cropName + ' · ' + entry.name : entry.name;
      if (!products.has(key)) products.set(key, { key, cropId, thing, unit, name });
    }
    const initKey = typeof initial === 'string' ? initial : initial?.key;
    if (initial && typeof initial === 'object' && initial.key && !products.has(initial.key)) {
      products.set(initial.key, initial);
    }
    const options = [...products.values()].sort((a,b) => a.name.localeCompare(b.name));
    if (!options.length) return;
    // what the season's forecast has to sell comes first, in the table's own words for its unit; the rest of the library after it
    const forecast = r => commercial.rows.some(x => x.key === r.key && x.total > 1e-9), option = r => h('option', { value: r.key }, r.name + ' · ' + (F.unitWord(2, r.unit, r.group) || 'each'));
    const mine = options.filter(forecast), rest = options.filter(r => !forecast(r));
    const select = h('select', { 'aria-label': 'Demand product' }, mine.length && rest.length ? [h('optgroup', { label: 'In this season’s forecast' }, mine.map(option)), h('optgroup', { label: 'Not in the forecast' }, rest.map(option))] : options.map(option));
    // an option may be a product with no forecast line of its own: the week's stock is read from the forecast's row of that key
    const here = thisWeek(commercial), stock = r => commercial.rows.find(x => x.key === r.key), ready = mine.find(r => { const row = stock(r); return !!row && F.sum(row.days, here.i0, here.i1) > 1e-9; });
    select.value = (initKey && products.has(initKey) ? initKey : (ready || mine[0] || options[0]).key);
    const week = h('select', { 'aria-label': 'Demand week' }, weeks.map(w => h('option', { value: w.key },
      w.start.getFullYear() === w.end.getFullYear() ? 'Week of ' + day(w.start) :
        day(w.start) + ', ' + w.start.getFullYear() + ' – ' + day(w.end) + ', ' + w.end.getFullYear())));
    const curCommercial = thisWeek(commercial);
    const initialCol = weeks.find(w => w.key === initialWeek) || (curCommercial && weeks.find(w => w.key === curCommercial.key)) || weeks[0];
    if (initialCol) week.value = initialCol.key;
    const body = h('div'), dialog = h('dialog.dialog.wide', { 'aria-label': 'Weekly buyer demand' }, h('h2', 'Weekly buyer demand'),
      h('div.su-pair', h('label.fld','Crop and selling unit',select), h('label.fld','Week',week)), body);
    const close = () => dialog.close();
    let dirtyDemand = false, displayedProduct, displayedWeek;
    function show() {
      displayedProduct = select.value; displayedWeek = week.value; dirtyDemand = false;
      const row = products.get(select.value), col = weeks.find(w => w.key === week.value) || weeks[0];
      if (!row || !col) return;
      const rows = buyerDemand(row, col.key);
      const { available, picking } = weeklySupply(commercial, row, col);
      const customers = App.state.plan.customers || [], fields = [];
      const lines = h('div',{oninput:() => { dirtyDemand = true; }}), summary = h('p', {role:'status'}), action = planFromPeriod(row, col, close, available, () => storeDemand());
      const save = h('button.btn.primary', { type:'button' }, 'Save demand');
      const savedUnit = n => num(n, 3) + ' ' + (F.unitWord(n, row.unit, row.group) || 'each');
      const isBlankSaved = f => !!f.saved && !f.removed && !f.amount.validity.badInput && f.amount.value === '';
      const total = () => fields.reduce((v, f) => {
        if (f.removed) return v;
        if (isBlankSaved(f)) return v + f.saved.amount;
        if (f.amount.validity.badInput || !f.amount.validity.valid) return v;
        return v + (Number(f.amount.value) || 0);
      }, 0);
      const start = E.d2s(col.start), end = E.d2s(col.end);
      const entries = commercialHarvest.filter(x => x.cropId === row.cropId && x.unit === row.unit &&
        (x.thing || '') === (row.thing || '') && x.date >= start && x.date <= end);
      const marketable = entries.reduce((n, x) => n + x.marketable, 0), culls = entries.reduce((n, x) => n + x.culls, 0);
      const harvestBalance = h('span');
      const comparison = h('section', { 'aria-label':'Commercial week comparison', dataset:{hook:'fc-week-comparison'} },
        h('h3', 'Commercial week · ' + row.unit), summary,
        h('p', 'Forecast picking ' + num(picking, 3) + ' ' + row.unit, h('br'),
          entries.length ? num(marketable,3) + ' marketable picked · ' + num(culls,3) + ' culls' : 'No commercial harvest recorded for this product and week.',
          entries.length ? [h('br'), 'Marketable picking ' + pickingBalance(marketable, picking, row.unit, 'forecast')] : null,
          harvestBalance));
      function update() {
        const sum = total(), gap = Math.max(0,sum - available);
        const surplus = available - sum;
        const forecastBalance = gap > 1e-9 ? num(gap,3) + ' more needed' : surplus > 1e-9 ? num(surplus,3) + ' above orders' : 'matches orders';
        const blanks = fields.filter(isBlankSaved);
        const base = num(sum,3) + ' ordered · ' + num(available,3) + ' forecast available · ' + forecastBalance;
        summary.textContent = blanks.length
          ? base + ' · ' + (blanks.length === 1
            ? blanks[0].saved.buyer + '’s saved ' + savedUnit(blanks[0].saved.amount) + ' is blank. Restore or remove it before saving.'
            : num(blanks.length) + ' saved requests are blank. Restore or remove each before saving.')
          : base;
        harvestBalance.textContent = entries.length && sum > 0 ? ' · ' + pickingBalance(marketable, sum, row.unit, 'orders') : '';
        if (action) {
          action.target.value = String(sum); action.update();
          action.button.disabled ||= gap <= 1e-9;
        }
      }
      let rowSeq = 0;
      function line(entry) {
        const saved = entry ? { ...entry } : null;
        const seq = ++rowSeq;
        const blankId = 'hvDemandBlank' + seq;
        const buyer = h('input', {
          type: 'text',
          value: saved?.buyer || '',
          placeholder: 'Buyer name',
          'aria-label': 'Buyer',
          'aria-invalid': 'false',
          list: 'seasonBuyerNames',
          maxLength: 120,
          oninput: () => {
            buyer.setAttribute('aria-invalid', 'false');
          },
        });
        const amount = h('input', {
          type: 'number',
          min: 0,
          max: 1000000,
          step: F.counted(row.unit) ? '1' : 'any',
          value: saved?.amount ?? '',
          'aria-label': 'Ordered quantity',
          'aria-invalid': 'false',
        });
        const pair = h('div.su-pair', h('label.fld', 'Buyer', buyer), h('label.fld', 'Quantity (' + row.unit + ')', amount));
        const field = { buyer, amount, saved, removed: false, sync: () => {} };
        let blankNote = null;
        let removedNote = null;
        if (saved) {
          const savedLabel = savedUnit(saved.amount);
          const restore = () => {
            field.removed = false;
            pair.hidden = false;
            amount.value = String(saved.amount);
            if (!buyer.value.trim()) {
              buyer.value = saved.buyer;
            }
            buyer.setAttribute('aria-invalid', 'false');
            dirtyDemand = true;
            sync();
            update();
            amount.focus();
          };
          const remove = () => {
            field.removed = true;
            pair.hidden = true;
            dirtyDemand = true;
            sync();
            update();
            removedRestore.focus();
          };
          const restoreBtn = h('button.btn.small', {
            type: 'button',
            dataset: { hook: 'fc-demand-restore' },
            onclick: restore,
          }, 'Restore ' + savedLabel);
          const removeBtn = h('button.btn.small.danger', {
            type: 'button',
            dataset: { hook: 'fc-demand-remove' },
            onclick: remove,
          }, 'Remove');
          blankNote = h('div.hv-demand-note', {
            id: blankId,
            hidden: true,
            dataset: { hook: 'fc-demand-blank' },
          },
            h('span', saved.buyer + '’s saved ' + savedLabel + ' is blank.'),
            restoreBtn,
            removeBtn);
          const removedRestore = h('button.btn.small', {
            type: 'button',
            dataset: { hook: 'fc-demand-restore-removed' },
            onclick: restore,
          }, 'Restore ' + savedLabel);
          removedNote = h('div.hv-demand-note.removed', {
            hidden: true,
            dataset: { hook: 'fc-demand-removed' },
          },
            h('span', saved.buyer + ' (' + savedLabel + ') will be removed when you save.'),
            removedRestore);
        }
        const sync = () => {
          const blank = isBlankSaved(field);
          const bad = !field.removed && (amount.validity.badInput || !amount.validity.valid);
          amount.setAttribute('aria-invalid', blank || bad ? 'true' : 'false');
          if (blankNote) {
            blankNote.hidden = !blank;
            if (blank) {
              amount.setAttribute('aria-describedby', blankId);
            } else {
              amount.removeAttribute('aria-describedby');
            }
          }
          if (removedNote) {
            removedNote.hidden = !field.removed;
          }
        };
        field.sync = sync;
        amount.addEventListener('input', () => {
          sync();
          update();
        });
        const item = h('div.hv-demand-row', { dataset: { hook: 'fc-demand-row' } }, pair, blankNote, removedNote);
        fields.push(field);
        lines.append(item);
      }
      if (rows.length) rows.forEach(line); else line();
      function storeDemand() {
        const list = [], seen = new Set();
        for (const f of fields) {
          if (f.removed) continue;
          const buyer = f.buyer.value.trim(), amount = f.amount.valueAsNumber;
          if (f.amount.validity.badInput || !f.amount.validity.valid) {
            f.amount.setAttribute('aria-invalid', 'true');
            f.amount.focus();
            summary.textContent = F.counted(row.unit) ? 'Enter a whole quantity from zero to 1,000,000.' : 'Enter a quantity from zero to 1,000,000.';
            return false;
          }
          if (isBlankSaved(f)) {
            f.sync();
            f.amount.focus();
            summary.textContent = f.saved.buyer + '’s saved ' + savedUnit(f.saved.amount) + ' is blank. Restore it or remove it before saving.';
            return false;
          }
          if (f.amount.value === '') {
            if (!buyer) continue;
            f.amount.setAttribute('aria-invalid', 'true');
            f.amount.focus();
            summary.textContent = 'Enter a buyer and a positive quantity for each order.';
            return false;
          }
          if (amount === 0) continue;
          if (!buyer || !Number.isFinite(amount)) {
            if (!buyer) {
              f.buyer.setAttribute('aria-invalid', 'true');
              f.buyer.focus();
            } else {
              f.amount.setAttribute('aria-invalid', 'true');
              f.amount.focus();
            }
            summary.textContent = 'Enter a buyer and a positive quantity for each order.';
            return false;
          }
          const normalized = buyer.toLowerCase(), customer = customers.find(c => c.name?.trim().toLowerCase() === normalized);
          const sameSaved = f.saved && String(f.saved.buyer || '').trim().toLowerCase() === normalized;
          const buyerId = customer?.id || (sameSaved && f.saved.buyerId) || ('name/' + normalized);
          const id = JSON.stringify([col.key,row.key,buyerId]);
          if (seen.has(id)) {
            f.buyer.setAttribute('aria-invalid', 'true');
            f.buyer.focus();
            summary.textContent = 'Combine the two quantities for ' + buyer + '.';
            return false;
          }
          seen.add(id);
          list.push({id, buyerId, buyer, week:col.key, product:row.key, cropId:row.cropId, name:row.name, unit:row.unit, ...(row.thing ? {thing:row.thing} : {}), amount});
        }
        if (App.state.engine !== engine) { summary.textContent = 'The plan changed. Reopen buyer demand to see the current week.'; return false; }
        const before = App.state.plan.lrfNext?.buyerDemand || null;
        if (JSON.stringify(rows) === JSON.stringify(list)) return true;
        const after = [...(before || []).filter(x => !(x.product === row.key && x.week === col.key)), ...list];
        return App.commit('Save weekly buyer demand', [{kind:'own',key:'buyerDemand',before,after:after.length ? after : null}]);
      }
      save.onclick = () => { if (storeDemand()) { close(); UI.toast('Weekly buyer demand saved.'); } };
      if (action) {
        action.button.textContent = 'Save and plan the shortfall…';
      }
      const commitChoice = h('button.btn', {type:'button', onclick:() => line()}, 'Add buyer');
      const reference = chefRequests && initial?.key === row.key && initialWeek === col.key ?
        h('section', { 'aria-label': 'Chef requests' }, h('h3', 'Requested for review'),
          chefRequests.map(x => h('div', x.buyer.name + ' · ' + num(x.total, 3) + ' ' + row.unit)),
          h('p', 'Only enter orders you’ve agreed to fill.')) : null;
      UI.add(clear(body), reference, lines, commitChoice, comparison, action?.variety,
        h('div.dialog-actions', h('button.btn',{type:'button',onclick:close},'Cancel'), action?.button,save));
      update();
    }
    const names = [...new Set([...(App.state.plan.customers || []).map(c=>c.name), ...(App.state.plan.lrfNext?.buyerDemand || []).map(x=>x.buyer)])];
    dialog.append(h('datalist',{id:'seasonBuyerNames'},names.map(name=>h('option',{value:name}))));
    select.onchange = week.onchange = async () => {
      if (dirtyDemand) {
        const ok = await UI.confirm({ title: 'Discard unsaved changes?', body: 'Discard unsaved buyer quantities for this week?', confirmLabel: 'Discard', cancelLabel: 'Keep editing', danger: true });
        if (!ok) { select.value = displayedProduct; week.value = displayedWeek; return; }
      }
      show();
    };
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    show(); document.body.append(dialog); dialog.showModal();
  }
  function planFromPeriod(row, col, close, weeklyAvailable, beforePlan) {
    if (!plannable(row)) return null;
    const eng = App.state.engine, crop = eng.crop(row.cropId);
    // An old sale form stays in the records. A new succession must yield the very product and unit ordered.
    if (row.thing && !eng.thingsOf(row.cropId).some(t => t.counts && t.id === row.thing && t.unit === row.unit)) return null;
    const stock = model('commercial').rows.find(r => r.key === row.key);
    const available = weeklyAvailable ?? F.sendShown(stock ? F.sum(stock.days, col.i0, col.i1) : 0, row.unit);
    const units = F.unitWord(2, row.unit, row.group) || 'each';
    const target = h('input', { type: 'number', min: 0, step: 'any', inputmode: 'decimal', dataset: { hook: 'fc-target' } });
    const note = h('small', { dataset: { hook: 'fc-shortfall' }, 'aria-live': 'polite' });
    const defaultUnit = eng.unitOf(crop);
    const choices = !row.thing && row.unit !== defaultUnit
      ? eng.varietiesOf(crop.id).filter(v => eng.unitOf(crop, v) === row.unit) : [];
    if (!row.thing && row.unit !== defaultUnit && !choices.length) return null;
    const variety = choices.length > 1 ? h('select', { 'aria-label': 'Variety for the succession' },
      choices.map(v => h('option', { value: v.id }, v.name))) : null;
    const weekly = () => Math.max(0, target.valueAsNumber - available) * 7 / (col.i1 - col.i0 + 1);
    const button = h('button.btn', { type: 'button', id: 'hvPlan', dataset: { hook: 'fc-succession' }, onclick: () => {
      if (beforePlan && !beforePlan()) return;
      const want = target.value === '' ? null : Number(weekly().toFixed(6));
      close();
      App.openAhead({ mode: 'succession', by: 'amount', cropId: row.cropId, thing: row.thing || '',
        varietyId: variety ? variety.value : choices[0]?.id, from: E.d2s(col.start), to: E.d2s(col.end), want });
    } }, 'Plan a succession for these dates…');
    function update() {
      const empty = target.value === '' && !target.validity.badInput, gap = weekly();
      const tooLarge = gap > 1e6;
      button.disabled = !empty && (!target.validity.valid || !(gap > 0) || tooLarge);
      const have = F.sendAmount(available, row.unit, row.group);
      note.textContent = empty ? `${have} available to sell. Enter a target here or an additional amount in Successions.`
        : !target.validity.valid ? 'Enter a sales target of zero or more.' : tooLarge ? 'A succession can plan up to 1,000,000 a week.'
        : gap > 0 ? `${have} available to sell. Plan the remaining ${num(target.valueAsNumber - available, 3)} ${units}.`
        : `${have} available to sell. The forecast covers this target.`;
    }
    const demand = F.periods(model('commercial'), 'week').find(w => w.i0 === col.i0 && w.i1 === col.i1);
    const commitments = demand && demand.i1 - demand.i0 === 6 ? buyerDemand(row, demand.key) : [];
    if (commitments.length) target.value = String(commitments.reduce((n,x) => n + x.amount, 0));
    target.addEventListener('input', update);
    update();
    return { target, update, variety, fields: h('div', h('label.fld', h('span', `Sales target for this period (${units})`), target, note),
      variety ? h('label.fld', h('span', 'Variety for the succession'), variety) : null), button };
  }
  /** A short week of a crop: the period lies in one of the Forecast's own gaps of it (weeks between its first and last harvest with nothing
   *  picked, LRFForecast.gaps), or saved buyer demand exceeds commercial supply, and it is a crop that can go into an opening (js/openings.js). */
  function shortHere(row, col, part, target) {
    const eng = App.state.engine, S = root.LRFSuccession, c = eng.crop(row.cropId);
    if (!root.LRFOpenings || !S || !c || part === 'carried' || !S.candidates(eng, false).includes(c)) return false;
    if (target > 0) {
      const haveRaw = F.spanSupply(model('commercial'), App.seenEngine(), row.key, col.start, col.end, { use: 'commercial' }).available;
      const have = grain === 'day' ? F.shown(haveRaw) : F.sendShown(haveRaw, row.unit);
      if (target > have + 1e-9) return true;
    }
    if (grain === 'week') {
      const demand = buyerDemand(row, col.key).reduce((n, x) => n + x.amount, 0);
      if (demand > 0 && demand > weeklySupply(model('commercial'), row, col).available + 1e-9) return true;
    }
    if (F.sum(row.days, col.i0, col.i1) > 1e-9) return false;
    return F.gaps(shownModel(), [row]).some(g => g.i0 <= col.i0 && col.i1 <= g.i1);
  }
  /** How a planting is picked, in Crop data's own words, as a tag. */
  const PATTERN = { weekly: 'Gradually', once: 'Clear', spread: 'On demand' };
  /**
   * Does a planting take its harvest window from its crop's line? Not when it, or its variety, carries a window of its own, or it
   * has a last day of its own (js/cropdata.js).
   */
  const followsLine = root.LRFCropData.follows;
  /**
   * Where a figure comes from: the plantings picked in that stretch, one row each, with how each is picked as tags. A figure in
   * dollars comes only from the plantings that earn it: one for personal use, or with no price, is not among them.
   */
  function sources(row, col, part, opts = {}) {
    const eng = App.state.engine, picked = !dollars() && series === 'picked' && shownModel().keeps;
    const shows = App.shows(eng);   // a planting a part switched off in Features hides is not listed (#355); the row's figure still counts it
    const list = row.plantings.map(x => ({ ...x, here: F.share(x, col.i0, col.i1, picked, part) })).filter(x => x.here > 1e-9 && (!dollars() || x.here * (x.price || 0) > 1e-9) && shows.planting(x.p)).sort((a, b) => b.here - a.here), total = list.reduce((n, x) => n + x.here, 0);
    const worth = list.reduce((n, x) => n + x.here * (x.price || 0), 0);
    const close = () => { dialog.close(); dialog.remove(); };
    // Keep the Map's day when the planting is being picked on it; otherwise go to its first picking (a thing's own, where it has one).
    const go = x => {
      const first = x.from || x.r.first;
      const last = x.pattern === 'once' ? first : (x.to || x.r.last);
      const cur = App.state.date;
      const picking = E.dayDiff(cur, first) >= 0 && E.dayDiff(cur, last) <= 0;
      close();
      App.setDate(picking ? cur : first);
      App.setView('map');
      App.select({ type: 'planting', id: x.p.id });
    };
    const when = x => x.pattern === 'once' ? `all of it ${day(x.from || x.r.first)}` : `picked ${UI.span(x.from || x.r.first, x.to || x.r.last)}`;   // a thing picked on days of its own says those
    const tag = (kind, text, title) => h('span.fc-tag', { dataset: { hook: 'fc-tag', tag: kind }, title: title || null }, text);
    const tags = x => {
      const bed = eng.bedOf(x.p.bedId), own = bed && !eng.isRack(bed) && !followsLine(eng, x.p);
      return [tag('pattern', PATTERN[x.pattern] || PATTERN.spread, 'How it is picked: set for its crop on Crop data'),
        own ? tag('own', 'Own window', 'This planting, or its variety, has a harvest window or a last day of its own: the crop’s choice of window does not move it') : null,
        x.keep ? tag('keeps', `Keeps ${num(x.keep, 1)} wk`) : null, x.personal ? tag('personal', 'Personal use') : null,
        // E2c part 2: picked before its crop's days to harvest, and a young stand's share
        x.ahead ? tag('early', `${num(x.ahead)} d early`, `First picked ${num(x.ahead)} days before its days to harvest: “Days before” on its crop’s card`) : null,
        x.age ? tag('stand', `${x.age.season === 1 ? '1st' : '2nd'} season · ${num(x.age.share, 1)}%`, `Planted in ${x.age.year}: a young stand gives this share of a mature stand’s yield, from its crop’s card`) : null];
    };
    const planning = planFromPeriod(row, col, close);
    if (opts && opts.week && opts.week.target > 0 && planning && planning.target && planning.target.value === '') {
      planning.target.value = String(opts.week.target);
      planning.update();
    }
    const targetNow = () => {
      if (planning && planning.target) {
        const t = planning.target;
        if (t.value !== '' && t.validity.valid && Number.isFinite(t.valueAsNumber) && t.valueAsNumber > 0) return t.valueAsNumber;
        return null;
      }
      if (grain === 'week') {
        const sum = buyerDemand(row, col.key).reduce((n, x) => n + x.amount, 0);
        return sum > 0 ? sum : null;
      }
      return null;
    };
    // a week short of this crop leads to the ground that could fill it: the Openings list, on this crop
    const openingsSlot = h('div');
    const drawOpenings = () => {
      clear(openingsSlot);
      if (!shortHere(row, col, part, targetNow())) return;
      openingsSlot.append(h('p.hv-openings', h('button.link', { type: 'button', dataset: { hook: 'fc-openings' }, title: `The openings where ${row.name.toLowerCase()} would supply this ${grain}, with what each would add`, onclick: () => {
        const typed = targetNow(), demand = grain === 'week' ? buyerDemand(row, col.key).reduce((n, x) => n + x.amount, 0) : 0;
        const target = typed ?? (demand > 0 ? demand : null);
        close();
        root.LRFOpenings.open({ cropId: row.cropId, week: { key: row.key, unit: row.unit, from: col.start, to: col.end, grain, label: colTitle(col), target, part, use: target > 0 ? 'commercial' : model().personal ? shownModel().use : 'commercial' } });
      } }, 'Openings that fit')));
    };
    drawOpenings();
    if (planning && planning.target) planning.target.addEventListener('input', drawOpenings);
    const lead = `${F.amount(total, row.unit, row.group)} ${picked ? 'picked' : 'to sell'} · ${num(list.length)} planting${list.length === 1 ? '' : 's'}`;
    const addedNote = opts && opts.added ? h('p.hv-openings', { role: 'status', dataset: { hook: 'fc-from-added' } },
      `Added ${opts.added.says}. `,
      h('button.btn.small', {
        type: 'button',
        dataset: { hook: 'fc-from-undo' },
        onclick: () => {
          App.undo({ quiet: true });
          close();
          showPeriod(opts.week);
        },
      }, 'Undo')) : null;
    const dialog = h('dialog.dialog.wide', { id: 'hvFrom', dataset: { hook: 'fc-from' }, oncancel: e => { e.preventDefault(); close(); } },
      h('h2', `${row.name}${part === 'carried' ? `, carried in from ${(row.carriedFrom && row.carriedFrom.length ? row.carriedFrom : [App.planYear() - 1]).join(' and ')}` : ''}, ${colTitle(col)}`), h('p', { dataset: { hook: 'fc-from-lead' } }, lead, !picked && worth >= 1 ? ` · ${money(worth)}` : ''),
      addedNote,
      h('ul.hv-from', list.map(x => h('li.row', { dataset: { hook: 'fc-from-row', planting: x.p.id, pattern: x.pattern, here: String(x.here) } },
        root.LRFThumbs.el({ varietyId: x.p.varietyId, cropId: x.p.cropId, color: eng.cropColor(x.r.c), label: x.r.c.vname || x.r.c.name, size: 40 }),
        h('span', h('b.row-name', { dataset: { hook: 'fc-from-variety' } }, x.r.c.vname || 'No variety chosen'),
          h('span.row-detail', h('span', { dataset: { hook: 'fc-from-bed' } }, App.bedLabel(x.r.b, eng)), ` · ${when(x)}`), h('span.fc-tags', tags(x))),
        h('span.row-word', h('span', { dataset: { hook: 'fc-from-amount' } }, F.amount(x.here, row.unit, row.group)),
          h('button.link', { type: 'button', dataset: { hook: 'fc-from-map' }, onclick: () => go(x) }, 'Show on the map'))))),
      openingsSlot,
      planning?.fields,
      grain === 'week' ? h('button.btn.small', {type:'button',onclick:() => { close(); openBuyerDemand(row,col.key); }}, 'Weekly buyer demand…') : null,
      h('div.dialog-actions',
        planning?.button,
        h('span.grow'),
        h('button.btn.primary', { type: 'button', onclick: close }, 'Done')));
    document.body.append(dialog); dialog.showModal();
  }
  /** Reopen a Forecast period popup (the way back from Openings after Plant, and after Undo there). */
  function showPeriod(week, opts = {}) {
    if (!week) return false;
    if (week.use === 'commercial' && use === 'personal') { use = 'commercial'; dirty = true; }
    if (App.state.view !== 'harvest') App.setView('harvest');
    if (dirty) render();
    const m = shownModel();
    const row = m.rows.find(r => r.key === week.key);
    if (!row) return false;
    const fromIso = E.d2s(week.from);
    const toIso = E.d2s(week.to);
    const col = F.periods(m, week.grain || grain).find(c => E.d2s(c.start) === fromIso && E.d2s(c.end) === toIso);
    if (!col) return false;
    sources(row, col, week.part, { ...opts, week });
    return true;
  }

  /**
   * A week pressed in a crop's line. Week by week, one with nothing to sell opens the card of its empty stretch (js/gapcard.js), which
   * leads on to the week's own window; any other opens that window at once, as an empty day or month does.
   */
  function pressed(row, col, part, cell) {
    const m = shownModel(), usual = x => S().usualWeek(x.weeks);
    const shown = grain === 'week' && part !== 'carried' && root.LRFGapCard && root.LRFGapCard.show({ eng: App.seenEngine(), model: m, use: model().personal ? m.use : 'commercial', row, col, cell, money,
      say: (n, x) => { const v = dollars() ? cash(n * x.worth / x.units) : qty(n, x.unit); return fit ? tight(v, dollars() ? n * x.worth / x.units : F.shown(n)) : v; },
      total: x => (dollars() ? money(x.worth) : F.amount(x.units, x.unit, x.group)), amount: x => F.amount(x.units, x.unit, x.group), week: x => qty(usual(x), x.unit),
      weekSays: `Week of ${day(col.start)}…`, week1: () => sources(row, col, part),
      beds: () => root.LRFOpenings.open(S().candidates(App.state.engine, false).some(c => c.id === row.cropId) ? { week: { key: row.key, unit: row.unit, from: col.start, to: col.end, grain, label: colTitle(col), target: null, part, use: model().personal ? m.use : 'commercial' }, cropId: row.cropId } : { cropId: '' }) });
    if (!shown) sources(row, col, part);
  }

  // ── the page ──
  /**
   * The page's figures (DESIGN.md, rule 1). Projected revenue for the season leads, at the largest size, as drawn in the audit
   * (round 5, section 2), with the week in hand's revenue at the right of the same line; under it one line of the season's own
   * figures: revenue by kind, the harvest season, the peak week, the season's trays and stems. The words are a grower's and an
   * accountant's: revenue, peak week, harvest (his, Nov 20: technical or financial, brief, and making sense).
   */
  const fig = (name, word, value, after, opts = {}) => h('span.fc-fig' + (opts.cls ? '.' + opts.cls : ''), { dataset: { hook: 'fc-fig', fig: name }, title: opts.title || null },
    word ? h('span', word + ' ') : null, h('b', value), after ? h('span', ' ' + after) : null);
  /** What the figures say beyond their line, for "?": the week's kinds in harvest, its trays and stems, the peak week, the year's edges. */
  let figNotes = [];
  const GROSS = 'Gross: marketable yield × sold share × each crop’s price, before costs';
  /**
   * The season's revenue week by week, drawn small beside projected revenue: one bar a week from the first week with revenue to the
   * last, in a light ink, the week in hand in orange (DESIGN.md, colour: an amount is ink; orange is "look here now"). Under the pointer
   * a week darkens and says its revenue; a click goes to that week, as a column's head does. The table under it is the full view.
   */
  function spark(weeks, wk, best) {
    const first = weeks.findIndex(w => w.worth >= 1), last = weeks.length - 1 - [...weeks].reverse().findIndex(w => w.worth >= 1);
    if (first < 0 || !best || best.worth < 1) return null;
    const shown = weeks.slice(first, last + 1), W = 7, BAR = 5, H = 28, top = best.worth;
    const bars = shown.map((w, i) => {
      const tall = w.worth >= 1 ? Math.max(2, Math.round((w.worth / top) * H)) : 0, x = i * W, y = H - tall, r = Math.min(2, tall / 2);
      // a bar grows from the baseline, square there and rounded at its top
      const d = tall ? `M${x} ${H}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + BAR - r}Q${x + BAR} ${y} ${x + BAR} ${y + r}V${H}Z` : '';
      return svg('g.fc-spark-week' + (w.c.key === wk.key ? '.now' : ''), { dataset: { hook: 'fc-spark-week', week: w.c.key, worth: String(w.worth) }, onclick: () => App.setDate(w.c.start) },
        svg('title', `Week of ${day(w.c.start)}: ${money(w.worth)}`),
        svg('rect.fc-spark-hit', { x: x - 1, y: 0, width: W, height: H }), d ? svg('path', { d }) : null);
    });
    return svg('svg.fc-spark', { viewBox: `0 0 ${shown.length * W - (W - BAR)} ${H}`, width: shown.length * W - (W - BAR), height: H, role: 'img', dataset: { hook: 'fc-spark' },
      'aria-label': `Revenue by week, ${day(shown[0].c.start)} to ${day(shown[shown.length - 1].c.start)}; peak week ${day(best.c.start)}, ${money(best.worth)}` }, bars);
  }
  /** A crop whose price is the library's and has not been looked at for the plan's year. */
  function priceUnconfirmed(eng, cropId, year) {
    const hc = eng.harvestFor(cropId);
    return !!hc && !root.LRFCropData.priceConfirmed(hc, year);
  }
  /** Under the figures: how much of the revenue stands on library prices nobody has looked at, and the way to look. The total counts it as ever. */
  function unconfirmedNote(m) {
    const eng = App.state.engine, unsure = m.rows.filter(r => r.worth >= 0.5 && !r.thing && priceUnconfirmed(eng, r.cropId, m.year));
    const ids = [...new Set(unsure.map(r => r.cropId))], worth = unsure.reduce((n, r) => n + r.worth, 0);
    if (!ids.length) return null;
    return h('div.hv-note', { dataset: { hook: 'fc-unconfirmed' }, title: `The price of ${ids.length === 1 ? 'this crop is' : 'these crops are'} the library's and ${ids.length === 1 ? 'has' : 'have'} not been looked at for ${m.year}. The total above counts ${ids.length === 1 ? 'it' : 'them'} as it always did.` },
      `${money(worth)} of this is at ${num(ids.length)} unconfirmed price${ids.length === 1 ? '' : 's'}. `,
      h('button.link', { type: 'button', dataset: { hook: 'fc-to-prices' }, onclick: () => root.LRFCropView.ask() }, 'Confirm them on Crop data'));
  }
  function figures(m, noYield) {
    // the harvest season starts with the year's own harvest: stock carried in from the year before is sold in the year, not picked in it
    const wk = thisWeek(m), now = F.glance(m, wk.i0, wk.i1), all = F.glance(m, 0, m.days - 1), s = F.season(m, m.rows.map(r => (r.carriedTotal > 1e-9 ? { days: r.days.map((v, i) => v - r.carried[i]) } : r)));
    const weeks = F.periods(m, 'week').map(c => ({ c, worth: m.rows.reduce((n, r) => n + F.sum(r.value, c.i0, c.i1), 0) }));
    let best = null;
    for (const w of weeks) if (!best || w.worth > best.worth) best = w;
    // one rule for every revenue figure here, the table's own (Codex on #94): the forecast's values summed, the season's as its foot
    // gives it and a week's as its column's foot does, so the lead, each kind, the week, the bars and the peak week all agree with it
    const season = m.rows.reduce((n, r) => n + r.worth, 0), weekWorth = m.rows.reduce((n, r) => n + F.sum(r.value, wk.i0, wk.i1), 0);
    const kinds = [[now.produce, 'vegetable', 'vegetables'], [now.micros, 'microgreen', 'microgreens'], [now.flowers, 'flower', 'flowers']].filter(x => x[0]).map(([n, one, many]) => `${num(n)} ${n === 1 ? one : many}`).join(' · ');
    // once anything is marked for personal use, each figure says which plantings it counts
    const marked = model().personal > 0, which = !marked ? '' : m.use === 'commercial' ? 'commercial only' : m.use === 'personal' ? 'personal use only' : 'personal use included';
    const worthSays = m.use === 'personal' ? 'personal use is not counted as revenue' : marked ? 'commercial only' : '';
    figNotes = [['Projected revenue', `${money(season)}, gross, at each crop’s price${worthSays ? ' · ' + worthSays : ''}`],
      [`Week of ${day(wk.start)}`, `${money(weekWorth)}${m.use === 'all' && worthSays ? ', ' + worthSays : ''} · ${kinds ? kinds + ' in harvest' : 'nothing in harvest'}${which ? ' · ' + which : ''}`],
      ['Microgreen trays', `${num(F.shown(now.trays))} that week · ${num(F.shown(all.trays))} for the season`],
      ['Flower stems', `${num(F.shown(now.stems))} that week · ${num(F.shown(all.stems))} for the season`],
      ...(best && best.worth > 0 ? [['Peak week', `${day(best.c.start)}, ${money(best.worth)}`]] : []),
      // the year's two edges (js/forecast.js): a pound is in the one season it is sold in
      ...(m.carried && m.carried.total > 1e-9 ? [[`Carried in from ${(m.carried.years.length ? m.carried.years : [m.year - 1]).join(' and ')}`, `${money(m.carried.worth)} of ${m.carried.crops.join(', ')}, picked before Jan 1 and still to sell. It is in this season's figures, on a line of its own under its crop`]] : []),
      ...(m.after && m.after.total > 1e-9 ? [['After Dec 31', `${money(m.after.worth)} more of ${m.after.crops.join(', ')}, picked or still in store after the year's end. It counts in ${m.year + 1}, not in this season's revenue`]] : [])];
    // revenue by kind, from the same rows as the season's own, so the kinds add up to it
    // a crop grown to sell that is forecast and has no price adds nothing to revenue, and nothing else on the page says so
    const noPrice = m.rows.filter(r => { const sold = r.plantings.filter(x => !x.personal); return r.total > 1e-9 && sold.length > 0 && sold.every(x => !(x.price > 0)); });   // by the price itself, never by a worth that rounds to nothing
    const byKind = F.GROUPS.map(([g, short]) => ({ g, short, worth: m.rows.filter(r => r.group === g).reduce((n, r) => n + r.worth, 0) })).filter(k => k.worth >= 1);
    const trays = F.shown(all.trays), stems = F.shown(all.stems);
    return h('p.frame-figs.fc-figs', { id: 'hvFigs', dataset: { hook: 'fc-figs', use: marked ? m.use : '' } },
      fig('season', '', money(season), `projected revenue${worthSays ? ' · ' + worthSays : ''}`, { cls: 'lead', title: GROSS }),
      // the season's revenue week by week, and the week in hand, which the stepper under it moves: its revenue and the crops in harvest
      spark(weeks, wk, best),
      fig('week', `Week of ${day(wk.start)}`, money(weekWorth), m.use === 'all' ? worthSays : which, { cls: weekWorth >= 1 ? 'now.keyed' : 'now', title: `Revenue the week of ${day(wk.start)}, at each crop’s price` }),
      fig('ready', '', `${num(now.crops)} crop${now.crops === 1 ? '' : 's'}`, `in harvest${m.use === 'all' && which ? ' · ' + which : ''}`),
      h('span.fc-break', { 'aria-hidden': 'true' }),
      byKind.length > 1 ? byKind.map(k => fig('kind', k.short, money(k.worth), '', { title: `${k.short}: projected revenue for the season` })) : null,
      fig('picking', 'Harvest', s ? UI.span(m.date(s.i0), m.date(s.i1)) : '—'),
      best && best.worth > 0 ? fig('peak', 'Peak week', `${day(best.c.start)}, ${money(best.worth)}`, '', { title: 'The week of the highest projected revenue' }) : null,
      trays ? fig('trays-season', '', num(trays), 'microgreen trays') : null,
      stems ? fig('stems-season', '', num(stems), 'flower stems') : null,
      // a planting the forecast can say nothing for: amber, a dot and a word (DESIGN.md, colour), where it is mended named in its title
      noYield.length ? fig('no-yield', '', `${num(noYield.length)} planting${noYield.length === 1 ? '' : 's'}`, 'with no yield set',
        { cls: 'short', title: `Nothing is forecast for ${noYield.length === 1 ? 'it' : 'them'} until the crop has a yield, on Crop data: ${[...new Set(noYield.map(u => u.r.c.name))].slice(0, 6).join(', ')}` }) : null,
      noPrice.length ? fig('no-price', '', `${num(noPrice.length)} crop${noPrice.length === 1 ? '' : 's'}`, 'with no price set',
        { cls: 'short', title: `${noPrice.length === 1 ? 'It is' : 'They are'} forecast and add${noPrice.length === 1 ? 's' : ''} nothing to revenue until ${noPrice.length === 1 ? 'it has' : 'they have'} a price, on Crop data: ${[...new Set(noPrice.map(r => r.name))].slice(0, 6).join(', ')}` }) : null);
  }
  function columns(m) {
    const s = F.season(m), i = todayIndex(m);
    if (grain === 'day') { const a = thisWeek(m).i0; return F.periods(m, 'day', a, Math.min(m.days - 1, a + 27)); }   // four weeks, from the Monday of the planning week
    if (!s) return [];
    if (fit) return F.periods(m, 'week', s.i0, s.i1);   // the whole season, week by week, and nothing either side of it
    const lo = Math.min(s.i0, i), hi = Math.max(s.i1, i);
    return F.periods(m, grain, lo, hi);
  }
  function table(m, cols, rows) {
    const i = todayIndex(m), isNow = c => c.i0 <= i && c.i1 >= i, cash$ = dollars();
    const say = (text, n) => (fit ? tight(text, n) : text);
    // week by week, every other month's columns are shaded (February, April …): a week is in the month its Monday is in, as the
    // month names over the columns have it. By the month and by the day there is no band.
    const band = c => (grain === 'week' && c.start.getMonth() % 2 ? '.band' : ''), marks = c => (isNow(c) ? '.now' : '') + band(c);
    const next = ORDERS[(ORDERS.indexOf(order) + 1) % ORDERS.length];
    // the table is drawn afresh at a click: a keyboard keeps its place on the button (Codex on #99)
    const sortBtn = h('button.hv-sort', { type: 'button', id: 'hvSort', dataset: { hook: 'fc-sort', order }, title: `${ORDER_SAYS[order]}. Click for ${ORDER_SAYS[next].toLowerCase()}`, 'aria-label': `Season: ${ORDER_SAYS[order]}. Click for ${ORDER_SAYS[next].toLowerCase()}`,
      onclick: e => { e.stopPropagation(); const kept = document.activeElement === e.currentTarget; order = next; render(); if (kept && $('hvSort')) $('hvSort').focus(); } }, 'Season', order === 'name' ? null : h('span.hv-sort-arrow', { 'aria-hidden': 'true' }, order === 'high' ? ' ↓' : ' ↑'));
    const head = h('tr', h('th.hv-name', 'Crop'), h('th.hv-total', { 'aria-sort': order === 'high' ? 'descending' : order === 'low' ? 'ascending' : 'none' }, sortBtn),
      cols.map(c => h('th' + marks(c) + (c.weekend ? '.wkend' : ''), { scope: 'col', title: `Go to ${colTitle(c)}`, onclick: () => App.setDate(c.start), dataset: { col: c.key } }, h('b', c.top || ''), c.label)));
    const body = [];
    // a line of the table: in amounts, a crop's quantity each period; in dollars, what it is worth then. The figure in full is in its title.
    const line = (cls, label, total, series, row, maxOf, unit, part) => {
      const peak = maxOf != null ? maxOf : Math.max(0, ...cols.map(c => F.sum(series, c.i0, c.i1)));
      return h('tr' + cls, label, total, cols.map(c => {
        const v = F.sum(series, c.i0, c.i1), text = cash$ ? cash(v) : qty(v, unit && unit.unit), full = cash$ ? money(v) : unit ? F.amount(v, unit.unit, unit.group) : text;
        if (!text && !row) return h('td.hv-c.zero' + marks(c));
        const p = peak > 0 ? Math.round(10 + 52 * Math.min(1, v / peak)) : 10;
        return h('td.hv-c' + (!text ? '.zero' : '') + marks(c), { style: text ? { '--p': p + '%' } : null, dataset: row ? { hook: 'fc-period', from: E.d2s(c.start), to: E.d2s(c.end) } : null, title: row ? `${row.name}, ${colTitle(c)}: ${full}` : `${colTitle(c)}: ${full}`, onclick: row ? e => pressed(row, c, part, e.currentTarget) : null }, say(text, cash$ ? v : F.shown(v)));
      }));
    };
    const plain = (cls, label, total, value) => h('tr' + cls, label, total, cols.map(c => { const n = value(c), v = cash(n); return h('td' + marks(c), { title: v ? `${colTitle(c)}: ${v}` : null }, say(v, n) || ''); }));
    for (const [g, , long] of F.GROUPS) {
      const part = ordered(rows.filter(r => r.group === g));
      if (!part.length) continue;
      body.push(h('tr.hv-group', { dataset: { group: g } }, h('th', { colSpan: 2 }, long, h('small', `${num(F.cropCount(part))} crop${F.cropCount(part) === 1 ? '' : 's'}`)), cols.map(c => h('td' + band(c)))));
      for (const row of part) {
        const many = row.varieties.length > 1 || (row.varieties.length === 1 && row.varieties[0].id), isOpen = opened.has(row.key);
        const name = h('td.hv-name', h('button.hv-crop', { type: 'button', disabled: !many, 'aria-expanded': many ? String(isOpen) : null, style: { '--crop': row.color }, title: many ? `${isOpen ? 'Hide' : 'Show'} the varieties` : row.name,
          onclick: () => { if (isOpen) opened.delete(row.key); else opened.add(row.key); render(); } }, h('span.caret', many ? (isOpen ? '▾' : '▸') : ''), h('i'), h('span', row.name), h('small', F.unitWord(2, row.unit, row.group) || 'each')),
          // more or less of it wanted: the series tool, asked from the harvest end, on this crop's own season
          plannable(row) && row.thing ? h('button.hv-plan', { type: 'button', dataset: { crop: row.cropId, thing: row.thing }, 'aria-label': `Plan a succession of ${row.name}`, title: `A succession of ${row.name} to an amount a week: opens the Successions page`, onclick: () => App.openAhead({ mode: 'succession', by: 'amount', thing: row.thing, cropId: row.cropId }) }, 'plan…')
          : plannable(row) ? h('button.hv-plan', { type: 'button', dataset: { crop: row.cropId }, 'aria-label': `Plan a succession of ${row.name}`, title: `A succession of ${row.name.toLowerCase()} to an amount a week: opens the Successions page`, onclick: () => App.openAhead({ mode: 'succession', by: 'amount', cropId: row.cropId }) }, 'plan…') : null);
        // with stock carried in from the year before, the crop's line is the year's own and the carried stock is the line under it
        const carry = carries(m, row), cut = carry ? row.carriedTotal : 0, cutWorth = carry ? row.carriedWorth : 0;
        const whole = series === 'picked' && m.keeps ? row.pickedTotal : row.total - cut, worth = row.worth - cutWorth;
        const season = cash$ ? h('td.hv-total', { title: `${whole > 1e-9 ? F.amount(whole, row.unit, row.group) : '—'} to sell over the season` }, money(worth))
          : h('td.hv-total', { title: `${money(worth)} at its own price${row.keeps ? ` · keeps ${num(row.keeps, 1)} week${row.keeps === 1 ? '' : 's'} after picking` : ''}` }, whole > 1e-9 ? F.amount(whole, row.unit, row.group) : '—');
        const peak = Math.max(0, ...cols.map(c => F.sum(seriesOf(m, row), c.i0, c.i1)));
        body.push(line('.hv-row', name, season, ownOf(m, row), row, carry ? peak : null, row, carry ? 'own' : undefined));
        body[body.length - 1].dataset.crop = row.cropId;
        body[body.length - 1].dataset.group = g;
        body[body.length - 1].dataset.hook = 'fc-row';
        // weeks with none, written where the gap is (drawn by the style sheet over the empty cells, each of which stays its own week)
        if (grain === 'week' && root.LRFGapCard) for (const gap of root.LRFGapCard.written(m, row)) {
          const first = body[body.length - 1].querySelector(`td[data-from="${E.d2s(gap.start)}"]`);
          if (first) { first.dataset.gap = `${gap.weeks} weeks none`; first.style.setProperty('--n', gap.weeks); }
        }
        if (row.thing) body[body.length - 1].dataset.thing = row.thing;   // another thing the crop sells: a row of its own, in its own unit
        if (carry) {
          const from = `Carried in from ${(row.carriedFrom.length ? row.carriedFrom : [m.year - 1]).join(' and ')}`;
          body.push(line('.hv-var', h('td.hv-name', { title: `${row.name}: picked before Jan 1 and still to sell` }, from),
            h('td.hv-total', cash$ ? money(row.carriedWorth) : F.amount(row.carriedTotal, row.unit, row.group)), carriedOf(row), row, peak, row, 'carried'));
          Object.assign(body[body.length - 1].dataset, { hook: 'fc-carried', crop: row.cropId });
        }
        if (many && isOpen) {
          for (const v of row.varieties) { const vc = carries(m, v); body.push(line('.hv-var', h('td.hv-name', { title: v.name }, v.name), h('td.hv-total', cash$ ? money(v.worth - (vc ? v.carriedWorth : 0)) : F.amount(v.total - (vc ? v.carriedTotal : 0), row.unit, row.group)), ownOf(m, v), null, peak, row)); }
          if (g !== 'micro') body.push(h('tr.hv-var', h('td.hv-name', { colSpan: 2 }, 'Listed with ', h('button.btn.quiet.small.hv-move', { type: 'button', dataset: { hook: 'fc-move-group' }, onclick: () => moveCrop(row, g === 'flower' ? 'produce' : 'flower') }, `move to ${g === 'flower' ? 'vegetables' : 'flowers'}`)), cols.map(c => h('td' + band(c)))));
        }
      }
      // in dollars every kind adds up; in amounts trays add up, and so do stems, and pounds and heads and bunches do not
      if (cash$ ? part.length > 0 : g !== 'produce' && part.length > 1) {
        const all = new Float64Array(m.days); for (const r of part.filter(r => cash$ || g !== 'flower' || F.inStems(r))) { const src = seriesOf(m, r); for (let k = 0; k < m.days; k++) all[k] += src[k]; }
        const word = cash$ ? { produce: 'All vegetables', micro: 'All microgreens', flower: 'All flowers' }[g] : g === 'micro' ? 'All trays' : 'All stems';
        body.push(line('.hv-sum', h('td.hv-name', word), h('td.hv-total', cash$ ? money(part.reduce((n, r) => n + r.worth, 0)) : num(F.shown(F.sum(all, 0, m.days - 1)))), all, null, null, cash$ ? null : { unit: g === 'micro' ? 'tray' : 'stem', group: g }));
        body[body.length - 1].dataset.hook = 'fc-kind-total';
        body[body.length - 1].dataset.group = g;
      }
    }
    // each week's revenue, and the season's: in amounts and in dollars alike, the foot is in dollars
    const foot = plain('', h('td.hv-name', { title: GROSS, dataset: { hook: 'fc-revenue-label' } }, model().personal > 0 ? 'Revenue, commercial only' : 'Revenue'), h('td.hv-total', { dataset: { hook: 'fc-season-total' } }, money(rows.reduce((n, r) => n + r.worth, 0))), c => rows.reduce((n, r) => n + F.sum(r.value, c.i0, c.i1), 0));
    foot.dataset.hook = 'fc-week-totals';
    return h('div.hv-scroll' + (fit ? '.fit' : ''), { id: 'hvScroll', dataset: { hook: 'fc-scroll' } }, h('table.hv' + (fit ? '.fit' : ''), { id: 'hvTable', dataset: { hook: 'fc-table', measure, fit: fit ? 'season' : '' } }, h('thead', head), h('tbody', body), h('tfoot', foot)));
  }
  /** A crop the planner sorted wrongly is moved by hand, and stays moved. */
  function moveCrop(row, to) {
    const groups = { ...((App.state.plan.lrfNext || {}).groups || {}) };
    groups[row.cropId] = to;
    if (App.setOwn('groups', groups, `${row.name} listed with ${to === 'flower' ? 'flowers' : 'vegetables'}`)) UI.toast(`${row.name} is listed with ${to === 'flower' ? 'flowers' : 'vegetables'}.`, { label: 'Undo', run: App.undo });
  }
  // ── "?": what the page's paragraphs said, in the glossary's words (his notes of Nov 16, section 3) ──
  function lead(m, marked) {
    const b = text => h('b', text);
    return h('div.fc-lead', { id: 'hvLead', hidden: true, dataset: { hook: 'fc-lead' } },
      h('p', b('How the forecast is worked out'), h('br'), 'Amount = plants (or bed-feet, or trays) × marketable yield × sold share.'),
      h('p', b('When it lands'), ' follows each crop’s harvest pattern:', h('br'), 'Gradually: a week’s picking, every week of its harvest window.', h('br'), 'Clear: all of it on the day it is ready.', h('br'), 'On demand: spread evenly over its harvest window.'),
      h('p', 'Each crop is in the unit it is sold in. A live tray counts whole on the Monday it is due.'),
      h('p', b('Know this.'), ' Days to harvest are the same in every month, so an early or late planting is forecast as if it were midsummer. Read the ends of the season as optimistic.'),
      h('p', 'Change a figure on Crop data. Click a figure to see its plantings.'),
      marked ? h('p.hv-note', { id: 'hvOwnNote' }, `${num(marked)} planting${marked === 1 ? ' is' : 's are'} marked for personal use. ${marked === 1 ? 'It is' : 'They are'} picked and counted like any other, ${m.use === 'commercial' ? 'and left out of this page while it shows Commercial' : m.use === 'personal' ? 'and this page shows only those' : 'so the quantities here include them'}; revenue, and “A list to send…”, count only what is grown to sell.`) : null);
  }
  /** Draw the page afresh while Find a crop is being typed in: the new box takes the cursor, the selection and the phone's keyboard. */
  function redrawTyping(box) {
    const start = box.selectionStart, end = box.selectionEnd, dir = box.selectionDirection || 'none';
    render();
    const again = $('hvSearch');
    if (!again) return;
    again.focus({ preventScroll: true });
    if (start != null && end != null) again.setSelectionRange(start, end, dir);
    else again.setSelectionRange(query.length, query.length);
  }
  /** What "?" shows: the words kept unseen in the page, as they stand when it is opened. */
  function helpText() {
    const kept = $('hvLead');
    if (!kept) return null;
    const out = kept.cloneNode(true);
    out.hidden = false; out.removeAttribute('id'); out.dataset.hook = 'fc-help-text';
    for (const el of out.querySelectorAll('[id]')) el.removeAttribute('id');
    return out;
  }
  let helpBtn = null;
  function render() {
    if (!App.state.ready || App.state.view !== 'harvest') { dirty = true; return; }
    dirty = false; drawnFor = dayKey(); drawnSync = syncKey();
    if (root.LRFGapCard) root.LRFGapCard.close();   // its weeks are drawn in the table that goes
    const everything = model(), marked = everything.personal, m = shownModel(), host = $('hvWrap'), keepTop = host.parentElement.scrollTop, keepLeft = $('hvScroll') ? $('hvScroll').scrollLeft : null, wk = thisWeek(m);
    const needle = query.trim().toLowerCase();
    const rows = m.rows.filter(r => r.total > 0 && (group === 'all' || r.group === group) && (!needle || r.name.toLowerCase().includes(needle) || r.varieties.some(v => v.name.toLowerCase().includes(needle))));
    const cols = columns(m);
    const seg = (value, label) => h('button', { type: 'button', 'aria-pressed': String(!fit && grain === value), dataset: { hvGrain: value, hook: 'fc-by-choice' }, onclick: () => { grain = value; fit = false; render(); } }, label);
    const chip = (value, label, n) => h('button.chip', { type: 'button', 'aria-pressed': String(group === value), dataset: { hvGroup: value, hook: 'fc-filter' }, onclick: () => { group = value; render(); } }, label, h('small', num(n)));
    const search = h('input', { type: 'search', id: 'hvSearch', placeholder: 'Find a crop', value: query, autocomplete: 'off', 'aria-label': 'Find a crop or variety' });
    search.addEventListener('input', () => { query = search.value; redrawTyping(search); });
    const noYield = m.unset.filter(u => u.why.startsWith('no yield'));
    if (!helpBtn) helpBtn = UI.help(helpText, () => $('hvWrap'), () => figNotes, { id: 'hvHelp', label: 'How the forecast is worked out' });
    helpBtn.dataset.hook = 'fc-help';
    UI.add(clear(host),
      // the title and "?", and beside them the two things done from the page: plan more of a crop, send what is there
      h('header.as-head.hv-head', h('div.hv-head-text', h('h2', { id: 'hvTitle', dataset: { hook: 'fc-title' } }, 'Forecast'), helpBtn, lead(m, marked)),
        h('div.hv-head-acts', { style: { flexWrap: 'wrap', maxWidth: '100%', flexShrink: '1' } },
          h('button.btn', {type:'button', dataset:{hook:'fc-recorded'},onclick:recordedHarvest},'Recorded harvest…'),
          root.LRFChefSetup && chefShown() ? h('button.btn', {
            type: 'button', dataset: { hook: 'fc-chef-links' }, onclick: () => root.LRFChefSetup.open()
          }, 'Chef links…') : null,
          root.LRFChefInbox && chefShown() ? h('button.btn', { type:'button', dataset:{hook:'fc-inbox'},
            onclick: () => root.LRFChefInbox.open({ commercial: () => model('commercial'), supply: weeklySupply, plannable, review: openBuyerDemand })
          }, 'Chef inbox…') : null,
          root.LRFOrders && !framed && root.LRFOrders.enabled(App) ? h('button.btn', {
            type:'button', onclick:() => root.LRFOrders.open(App)
          }, 'Orders') : null,
          h('button.btn', { type:'button', dataset:{hook:'fc-buyers'}, onclick:()=>openBuyerDemand() }, 'Buyer demand…'),
          h('button.btn.primary', { type: 'button', id: 'hvShareBtn', onclick: share }, 'A list to send…'))),
      figures(m, noYield),
      unconfirmedNote(m),
      h('div.hv-bar',
        h('span.tr-stepper', h('button.icon-btn', { type: 'button', 'aria-label': 'Back one week', id: 'hvPrev', onclick: () => App.setDate(E.addDays(App.state.date, -7)) }, '‹'),
          h('b', { id: 'hvWeek' }, `Week of ${day(wk.start)}`), h('button.icon-btn', { type: 'button', 'aria-label': 'Forward one week', id: 'hvNext', onclick: () => App.setDate(E.addDays(App.state.date, 7)) }, '›')),
        h('div.seg', { role: 'group', 'aria-label': 'Show by', dataset: { hook: 'fc-by' } }, seg('day', 'Days'), seg('week', 'Weeks'), seg('month', 'Months'),
          // the one press: every week of the season on the screen at once, each week's total under it and the season's beside
          h('button', { type: 'button', id: 'hvSeason', 'aria-pressed': String(fit), dataset: { hvGrain: 'season', hook: 'fc-season-btn' }, title: 'Every week of the season on one screen, with each week’s revenue under it and the season’s total beside each crop', onclick: () => { fit = true; grain = 'week'; render(); } }, 'Whole season')),
        h('div.seg.fc-measure', { role: 'group', 'aria-label': 'Show as', dataset: { hook: 'fc-measure' } },
          [['amounts', 'Amounts', 'Each crop in the unit it is sold in'], ['dollars', 'Dollars', 'Revenue by crop, at its price, with each kind’s total']].map(([value, label, title]) => h('button', { type: 'button', 'aria-pressed': String(measure === value), title, dataset: { measure: value }, onclick: () => { measure = value; render(); } }, label))),
        m.keeps ? h('div.seg.hv-series', { role: 'group', 'aria-label': 'What to count', title: dollars() ? 'Dollars are always what there is to sell. Choose Amounts to see what is picked.' : 'Some crops keep after picking. To sell: what is there to sell each week, drawn down over the weeks it keeps. Picked: what comes out of the ground.' },
          ['days', 'picked'].map(value => h('button', { type: 'button', disabled: dollars(), 'aria-pressed': String(dollars() ? value === 'days' : series === value), dataset: { hvSeries: value }, onclick: () => { series = value; render(); } }, value === 'days' ? 'To sell' : 'Picked'))) : null,
        marked ? h('div.seg.hv-use', { id: 'hvUse', role: 'group', 'aria-label': 'Grown for', title: 'Everything that is picked, only what is grown to sell, or only what is marked for personal use. Revenue and the list to send count what is grown to sell.' },
          USES.map(([value, label]) => h('button', { type: 'button', 'aria-pressed': String(m.use === value), dataset: { hvUse: value }, onclick: () => { use = value; render(); } }, label))) : null,
        h('div.sd-filters', { role: 'group', 'aria-label': 'Which kinds' }, chip('all', 'All', F.cropCount(m.rows.filter(r => r.total > 0))), F.GROUPS.map(([g, short]) => chip(g, short, F.cropCount(m.rows.filter(r => r.total > 0 && r.group === g))))),
        h('span.grow'), search),
      !m.rows.some(r => r.total > 0) ? h('p.hv-empty', 'Nothing in this plan has a harvest to forecast yet.') : !rows.length ? h('p.hv-empty', 'No crop matches.') : table(m, cols, rows));
    host.parentElement.scrollTop = keepTop;
    const scroller = $('hvScroll'), at = fit ? 'season' : grain;
    fitHeight(scroller);
    if (scroller && fit) {
      scroller.scrollLeft = 0;
      // where even "1.2k" will not go in a column, the columns keep their shade and give their figure under the pointer
      const tbl = $('hvTable'), over = () => [...tbl.querySelectorAll('td.hv-c:not([data-gap]), tfoot td:not(.hv-name):not(.hv-total)')].some(td => td.scrollWidth > td.clientWidth + 1);
      tbl.classList.remove('bare');
      if (over()) tbl.classList.add('bare');
    } else if (scroller) {
      if (keepLeft != null && render.lastGrain === at) scroller.scrollLeft = keepLeft;
      else {   // the week in hand, three columns in, with a whole column against the crop names: never half of one
        const now = scroller.querySelector('thead th.now');
        if (now) { let first = now; for (let i = 0; i < 3 && first.previousElementSibling && first.previousElementSibling.dataset.col; i++) first = first.previousElementSibling; const edge = scroller.querySelector('thead .hv-total').getBoundingClientRect().right; scroller.scrollLeft = Math.max(0, scroller.scrollLeft + first.getBoundingClientRect().left - edge); }
      }
    }
    render.lastGrain = at;
  }
  /** The table's own scroll ends at the window's foot, so its last rows and the revenue line under them are never cut off below
   *  the page: its height is what is left under its top with the page at rest (scrolled back to 0), not a guess at the head above it. */
  function fitHeight(scroller) {
    if (!scroller || !scroller.offsetParent) return;   // a hidden page has no box to measure: it is fitted when next drawn or shown
    const view = scroller.closest('.view-harvest') || document.documentElement, bottom = Math.min(innerHeight, view.getBoundingClientRect().bottom);
    scroller.style.maxHeight = Math.max(240, Math.floor(bottom - (scroller.getBoundingClientRect().top + view.scrollTop) - 24)) + 'px';
  }
  function init() {
    // The table is some thousands of cells. It is drawn again when the plan changes, and otherwise only when what it would show
    // has changed: coming back to the page with nothing changed draws nothing, and a step of the date draws only when it moves
    // the column marked as now, the week named above it, or the columns' ends (dayKey). While another page shows, a change is
    // only noted (dirty), as the Timeline does.
    App.on('plan', render);
    App.on('view', () => { if (App.state.view !== 'harvest') { if (root.LRFGapCard) root.LRFGapCard.close(); return; } if (dirty || drawnFor !== dayKey() || drawnSync !== syncKey()) render(); else fitHeight($('hvScroll')); });
    App.on('date', () => { if (App.state.view !== 'harvest') dirty = true; else if (dirty || drawnFor !== dayKey()) render(); });
    const onSyncChange = () => {
      if (!App.state.ready) { dirty = true; return; }
      if (syncKey() === drawnSync) return;
      if (App.state.view !== 'harvest') { dirty = true; return; }
      const box = $('hvSearch');
      if (box && box === document.activeElement) redrawTyping(box); else render();
    };
    App.on('sync', onSyncChange);
    App.on('window', onSyncChange);
    // the whole season is fitted to the window as it is: a window made wider or narrower fits it again
    let soon = 0;
    root.addEventListener('resize', () => { fitHeight($('hvScroll')); if (!fit) return; if (App.state.view !== 'harvest') { dirty = true; return; } clearTimeout(soon); soon = setTimeout(render, 150); });
  }
  root.LRFHarvestView = { init, render, model, openBuyerDemand, showPeriod, get dirty() { return dirty; }, series: () => series, use: () => (model().personal ? use : 'all'), setUse(value) { if (USES.some(u => u[0] === value)) { use = value; render(); } },
    tight, measure: () => measure, setMeasure(value) { if (value === 'amounts' || value === 'dollars') { measure = value; render(); } }, fitted: () => fit, setFit(on) { fit = !!on; if (fit) grain = 'week'; render(); } };
})(window);
