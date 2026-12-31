/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the Forecast page (the view still called 'harvest' inside the planner).
 *
 * What the plan is expected to give, by day, week or month: vegetables, microgreen trays and flower
 * stems, a row to a crop, in amounts or in dollars, with each week's total and the season's. Over the
 * weeks stands their revenue. Weeks that follow each other are one bar, deeper the nearer a
 * week is to that crop's own best; a figure stands once, in the middle of the weeks it holds for. Crops with weeks to fill stand on top, each with the last day to
 * sow, and open Successions filled in. It opens on the whole season, fitted to the screen. A list for
 * one stretch can be copied, printed or downloaded to send to a chef.
 *
 * Every figure is the forecast's own (js/forecast.js), kept for the plan's engine: nothing here is worked
 * out afresh when the page draws again, and a change to the plan makes a new engine and a new forecast.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, F = root.LRFForecast;
  const P = root.LRFParts, { h, clear, num, day } = UI;
  const $ = UI.$;
  let dollarFormat = null;   // made once, at the first figure (as num, js/ui.js): never as the script loads
  const money = n => (dollarFormat || (dollarFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }))).format(Number(n || 0));
  let dirty = true, grain = 'week', group = 'all', query = '', series = 'days';   // series: what there is to sell ('days'), or what is picked ('picked')
  // measure: amounts, or dollars (what there is to sell, at each crop's own price). fit: the whole season's weeks fitted to the screen.
  let measure = 'amounts', fit = true;
  let page = 'sell', before = null;   // 'sell': what there is to sell; 'picked': what was picked against its forecast; 'asked': what restaurants have asked for; 'back': how good it was (js/lookbackpage.js); 'sold': last year's sales beside the plan (js/soldpage.js). before: how To sell was shown when it was left
  // the order of the crops under each heading: by revenue for the season, highest first or lowest first, or by name (the forecast's own
  // order). Revenue in Amounts too: pounds, bunches and heads cannot be ranked against each other, revenue can
  let order = 'high';
  const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const ORDERS = ['high', 'low', 'name'];
  const ORDER_SAYS = { high: 'Highest revenue first', low: 'Lowest revenue first', name: 'A to Z' };
  /** One heading's crops in the order chosen; ties, and the order by name, keep the forecast's own order. */
  const ordered = part => (order === 'name' ? part : part.map((r, k) => [r, k]).sort((a, b) => (order === 'high' ? b[0].worth - a[0].worth : a[0].worth - b[0].worth) || a[1] - b[1]).map(x => x[0]));
  const dollars = () => measure === 'dollars';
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
  /** The forecast of the open plan: every planting, or (which: 'commercial' | 'personal') one kind only. Of a part switched off on the farm's page it holds what was
   *  picked before that day and nothing after (js/forecast.js), so it is read from the whole plan. Kept with the plan's engine. */
  function model(which) {
    const eng = App.state.engine, key = which === 'commercial' || which === 'personal' ? which : 'all', all = F.kept(eng, { year: App.planYear() });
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
  // ── what restaurants have asked for (js/asked.js) ──
  // Kitchens' own plans are read from the chef links when Asked is opened, and again after five minutes; saved orders are in the plan.
  const ledgers = new WeakMap();
  let kitchens = { batches: [], at: 0, busy: false, trouble: '' };
  function asked() {
    const eng = App.state.engine, today = App.today();
    let kept = ledgers.get(eng);
    if (!kept || kept.from !== kitchens.batches || kept.today !== today) ledgers.set(eng, kept = { ...root.LRFAsked.read(model('commercial'), eng, { batches: kitchens.batches, today }), from: kitchens.batches, today });
    return kept;
  }
  const canAsk = () => App.buyerDemand().length > 0 || !!(root.LRFChefInbox && chefShown());
  const onAsked = () => page === 'asked' && canAsk();
  /** The harvest records the forecast stands beside: of a part switched off, what was picked before that day, as the forecast counts it. */
  function countedEntries() {
    const eng = App.state.engine;
    return App.harvestEntries().filter(x => { const p = x.plantingId && eng.planting(x.plantingId); return !p || root.LRFFeatures.counts(eng, p, x.date); });
  }
  // ── what was picked against its forecast (js/picked.js) ──
  const picks = new WeakMap();
  function picked() {
    const eng = App.state.engine, today = App.today();
    let kept = picks.get(eng);
    if (!kept || kept.today !== today) {
      picks.set(eng, kept = { ...root.LRFPicked.read(model('commercial'), eng, countedEntries(), today), today, sow: new Map() });
      const shows = App.shows(eng);
      if (!shows.all) {   // what was over or under in a part now left out says nothing of the beds that are left, so the advice is read from those alone
        const seen = App.seenEngine(), own = countedEntries().filter(x => shows.planting(eng.planting(x.plantingId)));
        const advice = new Map(root.LRFPicked.read(F.kept(seen, { year: App.planYear(), use: 'commercial' }), seen, own, today).rows.map(x => [x.row.key, x.advice]));
        for (const x of kept.rows) x.advice = advice.get(x.row.key) || null;
      }
    }
    return kept;
  }
  const canPick = () => picked().rows.some(x => x.weeks.some(w => w.recorded));
  const onPicked = () => page === 'picked' && canPick();
  // the season's end asks about the yields (js/yieldask.js): the Forecast opens on it until another side is chosen or it is answered
  let turned = false;
  const askYields = () => root.LRFYieldAsk.asking(), onYields = () => (page === 'yields' || !turned) && !!askYields();
  const onBack = () => page === 'back' && root.LRFLookBackPage.has(), onSold = () => page === 'sold' && root.LRFSoldPage.has();
  async function readKitchens() {
    if (kitchens.busy || !chefReady() || !root.LRFChefLinks || Date.now() - kitchens.at < 300000) return;
    kitchens.busy = true;
    let batches = kitchens.batches, trouble = '';
    try { ({ batches } = await root.LRFChefLinks.inbox()); } catch (err) { trouble = err && err.code === 'setup' ? err.message : 'The kitchens’ own plans could not be read. Only saved orders are counted here.'; }
    if (JSON.stringify(batches) === JSON.stringify(kitchens.batches)) batches = kitchens.batches;
    const same = batches === kitchens.batches && trouble === kitchens.trouble;
    kitchens = { batches, at: Date.now(), busy: false, trouble };
    if (!same) { dirty = true; if (App.state.view === 'harvest' && onAsked()) render(); }
  }

  /** What of the planning date the table shows: the week it is in (the week named, the column marked, and outside the season the
   *  columns' end, which is that whole week), its month (the column marked by the month), and by the day the day itself. Two dates
   *  with one key draw the same table. */
  let drawnFor = '', drawnSync = '', drawnGaps = null;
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
  const chefOwner = () => !framed && App.feature('restaurants') && App.syncInfo().configured && !App.friendsFarm() && (!root.LRFChefLinks || root.LRFChefLinks.owner());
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
  /** more: a line to add at the foot of the list, for what is there beyond the forecast. crops: the ids of the few it opens on, in place of every crop. */
  function share(more, crops) {
    // what is sent is what is for sale: plantings marked for personal use are not in it
    const eng = App.state.engine;
    const m = model('commercial'), left = model().personal, wk = thisWeek(m), weeks = F.periods(m, 'week'), at = weeks.findIndex(c => c.key === wk.key), s = F.season(m);
    const whole = sendModel(eng, m), few = crops ? { ...whole, rows: whole.rows.filter(r => crops.includes(r.cropId)) } : null;
    const buyerList = App.feature('restaurants') ? F.buyers(App.state.plan) : [];
    const ranges = [['this', `Week of ${day(wk.start)}`, () => ({ cols: [wk], grain: 'week' })], ['four', 'The next four weeks', () => ({ cols: weeks.slice(at, at + 4), grain: 'week' })],
      ['weeks', 'The whole season, week by week', () => ({ cols: s ? F.periods(m, 'week', s.i0, s.i1) : [], grain: 'week' })], ['months', 'The whole season, month by month', () => ({ cols: s ? F.periods(m, 'month', s.i0, s.i1) : [], grain: 'month' })]];
    const buyerSelect = h('select', { id: 'hvShareFor', dataset: { hook: 'fc-share-for' } },
      h('option', { value: '' }, 'Everyone'),
      buyerList.map((b, i) => h('option', { value: String(i) }, b.name)));
    const seasonOpt = h('option', { value: 'season' }, 'The whole season');
    const rangeOpts = ranges.map(([v, label]) => h('option', { value: v }, label));
    const range = h('select', { id: 'hvShareRange', 'aria-label': 'Which stretch' }, rangeOpts);
    const scopeNote = h('p.dlg-hint', { id: 'hvShareScope', hidden: true, dataset: { hook: 'fc-share-scope' } });
    const kind = h('select', { id: 'hvShareKind', 'aria-label': 'Which kinds' }, few ? h('option', { value: 'few' }, crops.length === 1 ? 'This crop' : `These ${num(crops.length)} crops`) : null, h('option', { value: '' }, 'Everything'), F.GROUPS.map(([g, short]) => h('option', { value: g }, `${short} only`)));
    const varieties = h('input', { type: 'checkbox', id: 'hvShareVar' }), prices = h('input', { type: 'checkbox', id: 'hvSharePrice' });
    const sheet = h('div.hv-sheet', { id: 'hvSheet', tabindex: 0 });
    let lastEveryoneRange = 'this';
    let plainText = '';
    const list = () => (kind.value === 'few' ? few : whole), grouped = () => (['', 'few'].includes(kind.value) ? undefined : kind.value);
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
            group: grouped(),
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
        options: { farm, grain, varieties: varieties.checked, prices: prices.checked, group: grouped() },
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
        parts.push(h('div.hv-sheet-sec', data.none));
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
        const data = F.seasonSheet(list(), state.options);
        plainText = F.seasonText(list(), state.options);
        renderSeasonPreview(data);
      } else {
        plainText = F.text(list(), state.cols, state.options);
        clear(sheet);
        sheet.textContent = plainText;
      }
      if (typeof more !== 'string') return;
      plainText = `${plainText.trimEnd()}\n\n${more}\n`;
      sheet.append(state.season ? h('div.hv-sheet-sec', more) : `\n\n${more}\n`);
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
        download(name, F.seasonCsv(list(), state.options), 'text/csv');
      } else {
        const name = `${slug(state.options.farm)}-availability-${m.year}.csv`;
        download(name, F.csv(list(), state.cols, state.options), 'text/csv');
      }
    };
    const dialog = h('dialog.dialog.wide', { id: 'hvShare', oncancel: e => { e.preventDefault(); close(); } },
      h('h2', 'A list to send'), h('p', 'What the plan expects to have, as plain text for an email or a text message. Quantities are rounded down, never up.'),
      left ? h('p.dlg-hint', { id: 'hvShareOwn' }, `${num(left)} planting${left === 1 ? '' : 's'} marked for personal use ${left === 1 ? 'is' : 'are'} left out of this list.`) : null,
      h('div.hv-opts', App.feature('restaurants') ? h('label', { htmlFor: 'hvShareFor' }, 'For', buyerSelect) : null, range, kind, h('label', varieties, 'Name the varieties'), h('label', prices, 'Show prices')),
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
    // in winter a few crops have nothing for weeks: they open on the season by the month then
    if (few) range.value = lastEveryoneRange = weeks.slice(at, at + 4).some(c => few.rows.some(r => F.sum(r.days, c.i0, c.i1) > 0)) ? 'four' : 'months';
    document.body.append(dialog); draw(); dialog.showModal();
  }
  /** A crop the Successions page can plan to a weekly amount. Tray crops follow weekly demand instead. */
  function plannable(row) { const eng = App.state.engine, c = eng.crop(row.cropId); return row.group !== 'micro' && !!root.LRFSuccessions && root.LRFSuccessions.plans(eng, c); }
  /** A forecast cell has a supply and dates. Only the grower can say the sales target for that period. */
  function recordedHarvest(at) {
    const m = model();
    const weeks = F.periods(m, 'week');
    const eng = App.state.engine;
    const entries = countedEntries();
    const firstDay = E.d2s(m.start);
    const lastDay = E.d2s(m.date(m.days - 1));
    const last = entries.filter(x => typeof x.date === 'string' && x.date >= firstDay && x.date <= lastDay && E.validDate(E.s2d(x.date))).map(x => x.date).sort().at(-1);
    const week = h('select', { 'aria-label': 'Harvest comparison week' }, weeks.map(w => h('option', { value: w.key },
      w.i1 - w.i0 === 6 ? 'Week of ' + day(w.start) : UI.span(w.start, w.end) + ' (' + m.year + ')')));
    const curWeek = thisWeek(m);
    const wantKey = typeof at === 'string' ? at : last ? E.d2s(F.monday(E.s2d(last))) : (curWeek && curWeek.key);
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
      const groups = new Map(), shows = App.shows(eng), hidden = x => !!x.plantingId && !shows.planting(eng.planting(x.plantingId));   // of a part now left out: one line a crop, and no bed is named
      for (const x of entries.filter(x => x.date >= E.d2s(c.start) && x.date <= E.d2s(c.end))) {
        const key = JSON.stringify([hidden(x) ? x.cropId : x.plantingId, x.thing, x.unit]);
        const a = groups.get(key) || { ...x, marketable: 0, culls: 0, from: new Set() };
        a.from.add(x.plantingId);
        a.marketable += x.marketable;
        a.culls += x.culls;
        groups.set(key, a);
      }
      clear(body);
      if (!groups.size) { body.append(h('p', 'No harvest entries for this week.')); return; }
      for (const x of groups.values()) {
        const row = m.rows.find(r => r.cropId === x.cropId && (r.thing || '') === x.thing && r.unit === x.unit);
        const plantings = (row?.plantings || []).filter(p => x.from.has(p.p.id));
        const expected = plantings.length || hidden(x) ? num(plantings.reduce((n, p) => n + F.share(p, c.i0, c.i1, true), 0), 2) : 'unavailable';
        body.append(h('p', h('b', x.name + ' · ' + (hidden(x) ? 'a part now left out' : x.space)), h('br'), num(x.marketable, 3) + ' marketable · ' + num(x.culls, 3) + ' culls · forecast picking ' + expected + ' (' + x.unit + ')'));
      }
    }
    week.onchange = show;
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    show();
    dialog.showModal();
  }
  function buyerDemand(row, week) {
    return App.buyerDemand().filter(x => x.product === row.key && x.week === week);
  }
  // Orders have one Monday key even across New Year. Add the two calendar slices before rounding a selling unit.
  function weeklySupply(commercial, row, week) {
    const { available, picking } = F.spanSupply(commercial, App.state.engine, row.key, week.start, week.end, { use: 'commercial' });
    return { available: F.sendShown(available, row.unit), picking };
  }
  function pickingBalance(picked, target, unit, against) {
    const difference = picked - target;
    return Math.abs(difference) < 1e-9 ? 'matches ' + against :
      num(Math.abs(difference),3) + ' ' + unit + (difference < 0 ? ' below ' : ' above ') + against;
  }
  function openBuyerDemand(initial, initialWeek) {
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
      // Two rows are one buyer when they come to the same account, or to none and the same name
      const accountFor = f => {
        const name = f.buyer.value.trim(), was = f.saved && F.buyerKey(f.saved.buyer) === F.buyerKey(name) ? f.saved.buyerId : '';
        // Turned to a name that another account spells just so, the row is that account's; any other spelling leaves it with the one it was saved for.
        return F.accountOf(customers, name !== String(f.saved?.buyer || '').trim() && customers.some(c => String(c.name || '').trim() === name) ? '' : was, name);
      };
      const buyerOf = f => accountFor(f)?.id || 'name/' + F.buyerKey(f.buyer.value);
      const twice = () => {
        const met = new Map();
        for (const f of fields) {
          if (f.removed || !f.buyer.value.trim() || !(f.amount.valueAsNumber > 0)) continue;
          if (met.has(buyerOf(f))) return { f, first: met.get(buyerOf(f)) };
          met.set(buyerOf(f), f);
        }
        return null;
      };
      const askTwice = () => {
        const hit = twice();
        for (const f of fields) f.offer(hit && hit.f === f ? hit.first : null);
        return hit;
      };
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
            for (const f of fields) f.offer(null);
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
        const twiceSays = h('span'), combine = h('button.btn.small', { type: 'button', dataset: { hook: 'fc-demand-combine' }, onclick: () => {
          const { amount: into } = field.first;
          into.value = String(Math.round((into.valueAsNumber + amount.valueAsNumber) * 1e6) / 1e6);
          field.removed = true;
          item.remove();
          into.dispatchEvent(new Event('input', { bubbles: true }));
          askTwice();
          into.focus();
        } }, 'Combine quantities');
        const twiceNote = h('div.hv-demand-note', { hidden: true, dataset: { hook: 'fc-demand-twice' } }, twiceSays, combine,
          h('button.btn.small', { type: 'button', dataset: { hook: 'fc-demand-edit' }, onclick: () => { field.offer(null); amount.focus(); amount.select(); } }, 'Edit'));
        const field = { buyer, amount, combine, saved, removed: false, sync: () => {}, first: null, offer: first => {
          field.first = first;
          twiceNote.hidden = !first;
          if (first) twiceSays.textContent = `${first.buyer.value.trim()} is already here with ${savedUnit(first.amount.valueAsNumber)}.`;
        } };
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
          for (const f of fields) f.offer(null);
          sync();
          update();
        });
        const item = h('div.hv-demand-row', { dataset: { hook: 'fc-demand-row' } }, pair, twiceNote, blankNote, removedNote);
        fields.push(field);
        lines.append(item);
      }
      if (rows.length) rows.forEach(line); else line();
      askTwice();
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
          const who = buyerOf(f), account = accountFor(f), sameSaved = f.saved && F.buyerKey(f.saved.buyer) === F.buyerKey(buyer);
          if (seen.has(who)) {
            const { f: again, first } = askTwice();
            again.buyer.setAttribute('aria-invalid', 'true');
            again.combine.focus();
            summary.textContent = first.buyer.value.trim() + ' is here twice. Combine the quantities, or edit one.';
            return false;
          }
          seen.add(who);
          const buyerId = account?.id || (sameSaved && f.saved.buyerId) || who, id = JSON.stringify([col.key,row.key,buyerId]);
          list.push({id, buyerId, buyer: account?.name?.trim() || buyer, week:col.key, product:row.key, cropId:row.cropId, name:row.name, unit:row.unit, ...(row.thing ? {thing:row.thing} : {}), amount});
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
      UI.add(clear(body), lines, commitChoice, comparison, action?.variety,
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
      const haveRaw = F.spanSupply(model('commercial'), eng, row.key, col.start, col.end, { use: 'commercial' }).available;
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
    const eng = App.state.engine, picked = opts.picked || (!dollars() && series === 'picked' && shownModel().keeps);
    // What a part of the farm now left out gave is in the figure but not in the list: its beds are on no page, so one line says how much it is.
    const shows = App.shows(eng), all = row.plantings.map(x => ({ ...x, here: F.share(x, col.i0, col.i1, picked, part) })).filter(x => x.here > 1e-9 && (!dollars() || x.here * (x.price || 0) > 1e-9)).sort((a, b) => b.here - a.here), list = all.filter(x => shows.planting(x.p));
    const total = all.reduce((n, x) => n + x.here, 0);
    const worth = all.reduce((n, x) => n + x.here * (x.price || 0), 0), gone = total - list.reduce((n, x) => n + x.here, 0);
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
      return [tag('pattern', PATTERN[x.pattern] || PATTERN.spread, 'How it is picked: set for its crop on Crops'),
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
    const lead = `${F.amount(total, row.unit, row.group)} ${opts.picked ? 'forecast' : picked ? 'picked' : 'to sell'} · ${num(list.length)} planting${list.length === 1 ? '' : 's'}`;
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
      gone > 1e-9 ? h('p.hv-openings', { dataset: { hook: 'fc-from-gone' } }, `${F.amount(gone, row.unit, row.group)} of it is from a part of the farm that is now left out.`) : null,
      openingsSlot,
      planning?.fields,
      grain === 'week' && App.feature('restaurants') ? h('button.btn.small', {type:'button',onclick:() => { close(); openBuyerDemand(row,col.key); }}, 'Weekly buyer demand…') : null,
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
    if (onYields()) turnTo('sell');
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

  // ── the page ──
  /** What the page says beyond what stands on it, for "?": the week's kinds in harvest, trays and stems, the harvest season, the peak week, the year's edges. */
  let figNotes = [];
  const HILL = 116;   // px, over the weeks
  const GROSS = 'Gross: marketable yield × sold share × each crop’s price, before costs';
  /** What the head shows: the season's revenue and each kind's, each week's in kinds, and what of the plan the forecast can say nothing for. */
  function figures(m, cols) {
    // the harvest season starts with the year's own harvest: stock carried in from the year before is sold in the year, not picked in it
    const wk = thisWeek(m), now = F.glance(m, wk.i0, wk.i1), all = F.glance(m, 0, m.days - 1), s = F.season(m, m.rows.map(r => (r.carriedTotal > 1e-9 ? { days: r.days.map((v, i) => v - r.carried[i]) } : r)));
    let best = null;
    for (const c of F.periods(m, 'week')) { const worth = m.rows.reduce((n, r) => n + F.sum(r.value, c.i0, c.i1), 0); if (!best || worth > best.worth) best = { c, worth }; }
    // one rule for every revenue figure here, the table's own: the forecast's values summed, the season's as its foot
    // gives it and a week's as its column's foot does, so the lead, each kind, the bars and the peak week all agree with it
    const season = m.rows.reduce((n, r) => n + r.worth, 0), weekWorth = m.rows.reduce((n, r) => n + F.sum(r.value, wk.i0, wk.i1), 0);
    const kinds = [[now.produce, 'vegetable', 'vegetables'], [now.micros, 'microgreen', 'microgreens'], [now.flowers, 'flower', 'flowers']].filter(x => x[0]).map(([n, one, many]) => `${num(n)} ${n === 1 ? one : many}`).join(' · ');
    // once anything is marked for personal use, each figure says which plantings it counts
    const marked = model().personal > 0, which = !marked ? '' : m.use === 'commercial' ? 'commercial only' : m.use === 'personal' ? 'personal use only' : 'personal use included';
    const worthSays = m.use === 'personal' ? 'personal use is not counted as revenue' : marked ? 'commercial only' : '';
    figNotes = [['Projected revenue', `${money(season)}, gross, at each crop’s price${worthSays ? ' · ' + worthSays : ''}`],
      [`Week of ${day(wk.start)}`, `${money(weekWorth)}${m.use === 'all' && worthSays ? ', ' + worthSays : ''} · ${kinds ? kinds + ' in harvest' : 'nothing in harvest'}${which ? ' · ' + which : ''}`],
      ...(s ? [['Harvest', UI.span(m.date(s.i0), m.date(s.i1))]] : []),
      ...(best && best.worth > 0 ? [['Peak week', `${day(best.c.start)}, ${money(best.worth)}`]] : []),
      ['Microgreen trays', `${num(F.shown(now.trays))} that week · ${num(F.shown(all.trays))} for the season`],
      ['Flower stems', `${num(F.shown(now.stems))} that week · ${num(F.shown(all.stems))} for the season`],
      // the year's two edges (js/forecast.js): a pound is in the one season it is sold in
      ...(m.carried && m.carried.total > 1e-9 ? [[`Carried in from ${(m.carried.years.length ? m.carried.years : [m.year - 1]).join(' and ')}`, `${money(m.carried.worth)} of ${m.carried.crops.join(', ')}, picked before Jan 1 and still to sell. It is in this season's figures, on a line of its own under its crop`]] : []),
      ...(m.after && m.after.total > 1e-9 ? [['After Dec 31', `${money(m.after.worth)} more of ${m.after.crops.join(', ')}, picked or still in store after the year's end. It counts in ${m.year + 1}, not in this season's revenue`]] : [])];
    const byKind = F.GROUPS.map(([g, name]) => { const rows = m.rows.filter(r => r.group === g); return { g, name, worth: rows.reduce((n, r) => n + r.worth, 0), cols: cols.map(c => rows.reduce((n, r) => n + F.sum(r.value, c.i0, c.i1), 0)) }; }).filter(k => k.worth >= 1);
    return { season, byKind, worthSays, marked };
  }
  /** The rows whose revenue stands on a crop's own price: `all`, and `unsure`, those at a price from the library that nobody has looked at for the year. */
  function pricesOf(m) {
    const eng = App.state.engine, all = m.rows.filter(r => r.worth >= 0.5 && !r.thing && eng.harvestFor(r.cropId));
    return { all, unsure: all.filter(r => !root.LRFCropData.priceConfirmed(eng.harvestFor(r.cropId), m.year)) };
  }
  /** What stands against the figures, in amber under them, each with the way to mend it: prices nobody has looked at, no price, no yield. */
  function doubts(m) {
    const eng = App.state.engine, names = list => [...new Set(list)].slice(0, 6).join(', '), many = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;
    const { unsure } = pricesOf(m), ids = new Set(unsure.map(r => r.cropId)), worth = unsure.reduce((n, r) => n + r.worth, 0), noYield = m.unset.filter(u => u.why.startsWith('no yield'));
    // a crop grown to sell that is forecast and has no price adds nothing to revenue: told by the price itself, never by a worth that rounds to nothing
    const noPrice = m.rows.filter(r => { const sold = r.plantings.filter(x => !x.personal); return r.total > 1e-9 && sold.length > 0 && sold.every(x => !(x.price > 0)); });
    const note = (name, words, title, press) => h('button', { type: 'button', dataset: { hook: 'fc-doubt', doubt: name }, title, onclick: press }, words);
    return [
      noYield.length ? note('no-yield', `${many(noYield.length, 'planting')} with no yield`, `Nothing is forecast for ${noYield.length === 1 ? 'it' : 'them'} until the crop has a yield, on Crops: ${names(noYield.map(u => u.r.c.name))}`, () => root.LRFCropView.check()) : null,
      noPrice.length ? note('no-price', `${many(noPrice.length, 'crop')} with no price`, `${noPrice.length === 1 ? 'It adds' : 'They add'} nothing to revenue until ${noPrice.length === 1 ? 'it has' : 'they have'} a price, on Crops: ${names(noPrice.map(r => r.name))}`, () => root.LRFCropView.ask()) : null,
      ids.size ? note('prices', `${many(ids.size, 'price')} to confirm`, `${money(worth)} of the revenue is at ${ids.size === 1 ? 'a price' : 'prices'} from the library that nobody has looked at for ${m.year}: ${names(unsure.map(r => r.name))}`, () => root.LRFCropView.ask()) : null].filter(Boolean);
  }
  function columns(m) {
    const s = F.season(m), i = todayIndex(m);
    if (onAsked()) {   // the season's weeks, and any week of the year something is asked for outside it
      const at = [...asked().rows.values()].flatMap(r => [...r.weeks.values()].flatMap(w => [m.index(w.from), m.index(w.to)])).map(n => Math.max(0, Math.min(m.days - 1, n)));
      if (s) at.push(s.i0, s.i1);
      return at.length ? F.periods(m, 'week', Math.min(...at), Math.max(...at)) : [];
    }
    if (onPicked()) {   // from the first week anything is picked to the last
      const at = picked().rows.flatMap(x => x.weeks.filter(w => w.forecast > 1e-9 || w.recorded).map(w => m.index(w.from)));
      return F.periods(m, 'week', Math.min(...at), Math.max(...at));
    }
    if (grain === 'day') { const a = thisWeek(m).i0; return F.periods(m, 'day', a, Math.min(m.days - 1, a + 27)); }   // four weeks, from the Monday of the planning week
    if (!s) return [];
    if (fit) return F.periods(m, 'week', s.i0, s.i1);   // the whole season, week by week, and nothing either side of it
    const lo = Math.min(s.i0, i), hi = Math.max(s.i1, i);
    return F.periods(m, grain, lo, hi);
  }

  // ── weeks to fill: the crops that have a gap still to come, on top, each with the last day to sow (js/weekstofill.js) ──
  const gapsNow = () => root.LRFWeeksToFill.now(() => {
    const box = $('hvSearch');
    if (box && box === document.activeElement) redrawTyping(box); else render();
  }), planGap = gap => root.LRFWeeksToFill.plan(gap);

  /** The gaps left empty on purpose, as the plan keeps them. The record is emptied and never taken away: two devices joined would bring it back (js/merge.js). */
  const leftEmpty = () => (App.state.plan.lrfNext || {}).gapsHidden || {};
  const keepEmpty = (after, words) => App.commit(words, [{ kind: 'own', key: 'gapsHidden', before: leftEmpty(), after }], { unchecked: true }) && UI.toast(`${words}.`, { label: 'Undo', run: App.undo });
  const leaveEmpty = gap => keepEmpty({ ...leftEmpty(), [root.LRFSuccession.gapKey(gap.row, gap)]: E.d2s(gap.to) }, `${UI.cropName(gap.row.name)}: ${UI.span(gap.from, gap.to)} left empty on purpose`);
  const ofRow = row => key => key.slice(0, -11) === row.key;   // a key is the row's own and the gap's first day (js/succession.js, gapKey)
  const showEmpty = row => keepEmpty(Object.fromEntries(Object.entries(leftEmpty()).filter(([key]) => !ofRow(row)(key))), `${UI.cropName(row.name)}: weeks to fill are shown again`);

  // ── the small windows that open under a key ──
  let menu = '';   // which of the head's two is open: 'show' or 'more'. Both are always in the page, so that Find can press what is in them
  function setMenu(name) {
    menu = name;
    for (const box of $('hvWrap').querySelectorAll('.np-fc-menu')) {
      const on = box.dataset.menu === name;
      box.querySelector('.np-pop').hidden = !on;
      box.querySelector('.np-key').setAttribute('aria-expanded', String(on));
    }
  }
  function menuOf(name, key, inside, cls = '') {
    key.setAttribute('aria-expanded', String(menu === name));
    key.setAttribute('aria-haspopup', 'true');
    return h('div.np-fc-menu', { dataset: { menu: name } }, key, h('div.np-pop' + cls, { role: 'group', 'aria-label': key.getAttribute('aria-label') || key.textContent, hidden: menu !== name }, inside));
  }
  const line = (words, small, press, more) => h('button', { type: 'button', ...more, onclick: () => { setMenu(''); shutRow(); press(); } }, h('b', words), small ? h('small', small) : null);
  let rowMenu = null;
  function shutRow(back) {
    if (!rowMenu) return;
    const { box, key } = rowMenu;
    rowMenu = null;
    box.remove();
    key.setAttribute('aria-expanded', 'false');
    if (back && key.isConnected) key.focus();
  }
  /** What else can be done with a crop, under the dots at the end of its name. On a phone, only what can be done there. */
  function openRow(key, row, { gaps, many }) {
    const was = rowMenu && rowMenu.key === key;
    shutRow();
    if (was) return;
    const eng = App.state.engine, phone = onPhone(), gap = gaps && gaps[0], name = UI.cropName(row.name), to = row.group === 'flower' ? 'produce' : 'flower';
    const box = h('div.np-pop.np-fc-row-menu', { role: 'group', 'aria-label': row.name },
      gap && gap.why ? h('p', { dataset: { hook: 'fc-gap-why' } }, `None from ${UI.span(gap.from, gap.to)}. ${gap.why}`) : null,
      gap ? line('Plan these weeks', '', () => planGap(gap), { dataset: { hook: 'fc-gap-plan' } }) : null,
      gap && !phone && root.LRFOpenings ? line('Openings that fit', '', () => root.LRFOpenings.open({ cropId: row.cropId, week: { key: row.key, unit: row.unit, from: gap.from, to: E.addDays(gap.from, 6), grain: 'week', label: `week of ${day(gap.from)}`, target: null, use: 'commercial' } }), { dataset: { hook: 'fc-gap-openings' } }) : null,
      gap ? line(`Leave ${UI.span(gap.from, gap.to)} empty`, 'It is not asked for again', () => leaveEmpty(gap), { dataset: { hook: 'fc-gap-hide' } }) : null,
      Object.keys(leftEmpty()).some(ofRow(row)) ? line('Show weeks left empty', '', () => showEmpty(row), { dataset: { hook: 'fc-gap-show' } }) : null,
      phone ? null : [plannable(row) && !gap ? line('Plan more', '', () => App.openAhead({ mode: 'succession', by: 'amount', cropId: row.cropId, ...(row.thing ? { thing: row.thing } : {}) }), { dataset: { hook: 'fc-plan' } }) : null,
      many ? line(opened.has(row.key) ? 'Hide the varieties' : 'Show the varieties', '', () => toggle(row), { dataset: { hook: 'fc-varieties' } }) : null,
      eng.crop(row.cropId) ? line(`Open ${name}`, '', () => root.LRFCropView.open(row.cropId), { dataset: { hook: 'fc-crop' } }) : null,
      row.group !== 'micro' ? line(`List with ${to === 'flower' ? 'flowers' : 'vegetables'}`, '', () => moveCrop(row, to), { dataset: { hook: 'fc-move-group' } }) : null]);
    $('hvWrap').append(box);
    const at = key.getBoundingClientRect(), high = box.offsetHeight, wide = box.offsetWidth;
    box.style.left = Math.max(8, Math.min(at.left, innerWidth - wide - 8)) + 'px';
    const under = innerHeight - 8 - high, top = ($('hvScroll') || $('hvWrap')).getBoundingClientRect().top;
    box.style.top = (at.bottom + 4 <= under ? at.bottom + 4 : at.top - 4 - high >= top ? at.top - 4 - high : Math.max(top, under)) + 'px';
    key.setAttribute('aria-expanded', 'true');
    rowMenu = { box, key };
    box.querySelector('button').focus({ preventScroll: true });
  }
  /** A crop's own line, asked for from another page: every crop there is to sell, for whatever was searched or chosen here could hide it. */
  function openCrop(cropId) {
    if (page !== 'sell' && before) ({ fit, grain } = before);
    page = 'sell'; use = 'all'; series = 'days'; group = 'all'; query = '';
    for (const row of shownModel().rows) if (row.cropId === cropId) opened.add(row.key);
    render();
    const line = $('hvWrap').querySelector(`tr[data-crop="${CSS.escape(cropId)}"] .np-fc-crop`);
    if (!line) return;
    line.scrollIntoView({ block: 'center' });
    line.focus({ preventScroll: true });
  }
  const toggle = row => { if (!opened.delete(row.key)) opened.add(row.key); render(); };

  const percent = n => `${(n * 100).toFixed(1)}%`;

  // ── on a phone: the crops with weeks of none, then every crop with its season as one bar ──
  const onPhone = () => document.body.classList.contains('phone');
  function phonePage(m) {
    const ask = onAsked(), s = F.season(m), cols = ask ? columns(m) : F.periods(m, 'week', s.i0, s.i1), months = F.periods(m, 'month', cols[0].i0, cols[cols.length - 1].i1), i0 = months[0].i0, days = months[months.length - 1].i1 - i0 + 1, share = n => `${(n / days * 100).toFixed(2)}%`;
    const shown = gapsNow().rows, short = m.rows.filter(r => shown.has(r.key)).sort(root.LRFWeeksToFill.bySowing(shown)), live = m.rows.filter(r => r.total > 0), left = ask ? askedRows(m, cols) : null, leftBy = new Map(left ? left.rest.map(x => [x.row.key, x]) : []);
    const said = (row, size, small) => [root.LRFThumbs.el({ cropId: row.cropId, color: row.color, label: row.name, size }), h('span', h('b', UI.cropName(row.name)), h('small', small))];
    const gapLine = row => {
      const gaps = shown.get(row.key), { offer, why } = gaps[0];
      return h('button', { type: 'button', 'aria-haspopup': why ? 'true' : null, 'aria-expanded': why ? 'false' : null, dataset: { hook: 'fc-short', crop: row.cropId }, onclick: e => (why ? openRow(e.currentTarget, row, { gaps }) : planGap(gaps[0])) },
        said(row, 40, gaps.map((g, k) => [k ? ', ' : null, h('span', UI.span(g.from, g.to))])), offer ? h('span.np-fc-sow', 'Sow by', h('b', day(offer.sow))) : why ? h('span.np-fc-why', 'See why') : null);
    };
    const shortLine = x => h('button', { type: 'button', dataset: { hook: 'fc-asked-short', crop: x.row.cropId }, onclick: () => planShort(x) },
      said(x.row, 40, [h('span', missingSays(x)), ' · ', h('span', `${F.amount(x.ask.week, x.row.unit, x.row.group)} a week`)]), x.offer ? h('span.np-fc-sow', 'Sow by', h('b', day(x.offer.sow))) : h('span.np-fc-why', plannable(x.row) ? 'Plan it' : 'Who asked'));
    /** The weeks of a crop, those that touch and are as strong as each other in one piece. */
    const bar = row => {
      const each = ask ? leftBy.get(row.key).weeks.map(w => w.left) : cols.map(c => F.sum(row.days, c.i0, c.i1)), peak = Math.max(...each), runs = [];
      cols.forEach((c, k) => {
        if (!(each[k] > 1e-9)) return;
        const last = runs[runs.length - 1], week = { i0: c.i0, i1: c.i1, part: each[k] / peak };
        if (last && last.i1 === c.i0 - 1) { last.i1 = c.i1; last.weeks.push(week); } else runs.push({ i0: c.i0, i1: c.i1, weeks: [week] });
      });
      // each week holds its own color over its middle, and the color runs from there to the next week's
      const colors = r => r.weeks.flatMap(w => [0.42, 0.58].map(x => `color-mix(in srgb, var(--np-fc-full) ${percent(w.part)}, var(--np-fc-pale)) ${percent((w.i0 - r.i0 + (w.i1 - w.i0 + 1) * x) / (r.i1 - r.i0 + 1))}`)).join(', ');
      return h('span.np-fc-year', { role: 'img', 'aria-label': runs.map(r => UI.span(m.date(r.i0), m.date(r.i1))).join(', ') }, runs.map(r => h('i', { 'data-kind': row.group, style: { left: share(r.i0 - i0), width: share(r.i1 - r.i0 + 1), '--np-fc-run': `linear-gradient(90deg, ${colors(r)})` } })));
    };
    const kinds = [['all', 'Every crop'], ...F.GROUPS].map(([g, words]) => [g, words, (ask ? left.rest.map(x => x.row) : live).filter(r => g === 'all' || r.group === g).length]).filter(x => x[2]);
    // the kind is chosen for the whole page, and here it may have no crop left: then every crop stands. Where each crop is short there is none to list at all
    const now = kinds.find(x => x[0] === group) || kinds[0] || ['all', 'Every crop', 0], rows = F.GROUPS.filter(([g]) => now[0] === 'all' || now[0] === g).flatMap(([g]) => (ask ? left.rest.map(x => x.row).filter(r => r.group === g) : ordered(live.filter(r => r.group === g))));
    const kindKey = P.key(now[1], () => setMenu(menu === 'kinds' ? '' : 'kinds'), { look: 'quiet' });
    kindKey.append(P.icon('down'));
    kindKey.dataset.hook = 'fc-kinds';
    const sold = ask ? [...left.short, ...left.rest].reduce((n, x) => n + x.sold, 0) : 0, whole = money(m.rows.reduce((n, r) => n + r.worth, 0));
    return [
      P.phoneHead('Forecast', { back: toMore, note: h('span', { title: GROSS, dataset: { hook: 'fc-worth' } }, ask ? `${money(sold)} asked of ${whole}` : `${whole} projected`) }),
      sidesRow(),
      ask && kitchens.trouble ? h('p', { role: 'status' }, kitchens.trouble) : null,
      ask && left.short.length ? h('section.np-fc-shorts', { dataset: { hook: 'fc-shorts' } }, h('h2', 'Weeks short'), left.short.map(shortLine)) : null,
      !ask && short.length ? h('section.np-fc-shorts', { dataset: { hook: 'fc-shorts' } }, h('h2', 'Weeks to fill'), short.map(gapLine)) : null,
      rows.length ? h('section.np-fc-every', { dataset: { hook: 'fc-every' } },
        h('div.np-fc-months', { 'aria-hidden': 'true' }, months.map((c, k) => h('span', { 'data-odd': k % 2 === 0, style: { width: share(c.i1 - c.i0 + 1) } }, UI.MONTHS[c.start.getMonth()][0]))),
        h('h2', kinds.length > 2 ? menuOf('kinds', kindKey, kinds.map(([g, words, n]) => line(words, `${num(n)}`, () => { group = g; render(); }, { 'aria-pressed': String(g === now[0]), dataset: { hook: 'fc-kind' } }))) : now[1]),
        h('ul', rows.map(row => h('li', { dataset: { hook: 'fc-crop-line', crop: row.cropId } }, said(row, 32, ask ? `${money(leftBy.get(row.key).open)} open` : F.amount(row.total, row.unit, row.group)), bar(row))))) : null];
  }

  // ── what To sell and Asked are both drawn with ──
  const amount = (n, unit, g) => { const [figure, ...word] = F.amount(n, unit, g).split(' '); return [h('b', figure), ' ', h('small', word.join(' ') || 'each')]; };
  function monthsOf(cols) {
    const months = cols.map(c => c.start.getMonth());
    return { months, first: months.map((n, k) => !k || n !== months[k - 1]), odd: months.map(n => n % 2 === 1) };
  }
  const inThousands = n => (n < 100 ? '<0.1' : (Math.floor(n / 100 + 1e-9) / 10).toFixed(1));
  const wideOf = cols => (fit ? (innerWidth - 400) / cols.length : 44);   // px a column, near enough to choose what is written in it
  const stacked = (cols, parts) => cols.map((c, k) => parts.reduce((n, x) => n + x.cols[k], 0));
  /**
   * Over the weeks: a bar a week, its parts on each other from the first up, then the month and the day. The best week of each month says its figure and the best of all says it in bold.
   * With `hill` that stands there in place of the bars, over all the weeks, and each month says what `month(c)` gives beside its name.
   */
  function weekHeads(m, cols, parts, says, { hill = null, month = null } = {}) {
    const i = todayIndex(m), { months, first, odd } = monthsOf(cols), total = stacked(cols, parts), top = Math.max(1, ...total);
    const bestOf = k => total[k] >= 1 && months.every((n, j) => n !== months[k] || total[j] < total[k] || (total[j] === total[k] && j >= k));
    const wide = wideOf(cols), roomOf = k => months.filter(n => n === months[k]).length * wide, whole = k => roomOf(k) >= 84;   // a month's name in full where its own columns hold the longest of them
    // a month that ends or starts beside a fuller week leaves its figure out where the two would run into each other
    const bar = k => h('span.np-fc-bar', { 'aria-hidden': 'true', dataset: { hook: 'fc-bar', worth: String(total[k]) } },
      bestOf(k) && !(wide < 40 && [k - 1, k + 1].some(j => total[j] > total[k] && bestOf(j))) ? h('small', { 'data-edge': first[k + 1] ? 'end' : k && first[k - 1] ? 'start' : null, 'data-peak': total[k] === top }, tight(money(total[k]), total[k])) : null,
      [...parts].reverse().map(x => (x.cols[k] / top * 72 >= 0.5 ? h('i', { dataset: { kind: x.g }, style: { height: `${(x.cols[k] / top * 72).toFixed(1)}px` } }) : null)));
    return cols.map((c, k) => {
      const now = c.i0 <= i && c.i1 >= i;
      return h('th', { scope: 'col', 'data-first': first[k], 'data-odd': odd[k], 'data-now': now, 'data-weekend': !!c.weekend, dataset: { col: c.key }, title: `Go to ${colTitle(c)}: ${says(c, total[k], k)}`, onclick: () => App.setDate(c.start) },
        hill ? (k ? null : hill) : bar(k), grain === 'month' ? null : h('b', first[k] ? (whole(k) ? LONG : UI.MONTHS)[months[k]] : '', first[k] && month && wide >= 33 && roomOf(k) >= 128 ? h('small', month(c)) : null), h('button', { type: 'button', 'aria-label': `Go to ${colTitle(c)}`, 'aria-current': now ? 'date' : null }, h('span', c.label)));
    });
  }
  /**
   * The weeks of one line. each: [{ text, own }], a week a column, `own` a figure written whatever the one before it is; of(column, k) gives { part, kind, press, title, dataset }. Weeks that follow
   * each other are one bar, `part` how near each is to the crop's fullest week, 0 to 1. The color of a week runs into the next one's; with `steps` it changes at the week's edge, where a color says what
   * kind of week it is and not how much. A figure stands once, in the middle of the weeks it holds for, and in each of them for a reader and for the pointer. `monthly` starts it again with each month:
   * where the table scrolls sideways the middle of a long stretch can be out of sight, and a month's figure must not read as the sum of several.
   */
  function weekCells(cols, each, of, { steps = false, monthly = false } = {}) {
    const { first } = monthsOf(cols), all = cols.map(of), like = k => k > 0 && k < cols.length && !!each[k].text && !each[k - 1].own && !each[k].own && !(monthly && first[k]) && each[k - 1].text === each[k].text;
    let from = 0, to = 0;   // the first and the last week of the figure in hand
    return cols.map((c, k) => {
      const { text } = each[k], { part, kind, low, press, title, dataset } = all[k], before = k > 0 && !!each[k - 1].text, after = k < cols.length - 1 && !!each[k + 1].text;
      if (!like(k)) { from = to = k; while (like(to + 1)) to++; }
      const middle = k === (from + to) >> 1, long = middle && to > from, edge = j => percent(steps ? part : (part + all[j].part) / 2);
      return h('td.np-fc-c', { 'data-kind': text ? kind : null, 'data-low': low, 'data-zero': !text, 'data-same': !!text && !middle, 'data-long': long, 'data-half': long && (to - from) % 2 === 1, 'data-in': !!text && !before, 'data-out': !!text && !after,
        style: text && kind ? `--np-fc-from: ${edge(before ? k - 1 : k)}; --np-fc-at: ${percent(part)}; --np-fc-to: ${edge(after ? k + 1 : k)}` : null, dataset, title, 'data-tag': !!text && !!title, onclick: press }, long ? h('span', text) : text);
    });
  }
  /** The season's revenue as hills, a kind on a kind: vegetables in front, what microgreens and then flowers add behind them, and the fullest week marked. */
  function revenueHill(cols, kinds, season) {
    const total = stacked(cols, kinds), top = Math.max(...total), rough = top / 2.4, ten = 10 ** Math.floor(Math.log10(Math.max(1, rough))), step = [5, 2, 1].find(n => n * ten <= rough) * ten || 1, TONE = { micro: 'micro', flower: 'flower' };
    const sheets = kinds.map((x, n) => ({ tone: TONE[x.g] || 'veg', points: stacked(cols, kinds.slice(0, n + 1)).map((v, k) => [k + 0.5, v]) })).reverse(), best = total.indexOf(top);
    return h('div.np-fc-hill', { dataset: { hook: 'fc-hill' } }, P.land({ label: `${money(season)} projected, the fullest week ${day(cols[best].start)}`, from: 0, to: cols.length, tall: HILL, sheets,
      scale: [1, 2, 3].map(n => n * step).filter(v => v <= top).map(v => [v, `$${tight(money(v), v)}`]), pins: [{ x: best + 0.5, figure: `$${tight(money(top), top)}`, look: 'strong' }] }));
  }
  const sheet = (name, more, cols, head, body, foot, lead = 2) => h('div.np-fc-scroll', { id: 'hvScroll', tabindex: 0, role: 'region', 'aria-label': name, dataset: { hook: 'fc-scroll' } },
    h('table.np-fc-table', { id: 'hvTable', style: { '--np-fc-weeks': cols.length }, ...more },
      h('colgroup', Array.from({ length: lead }, () => h('col')), monthsOf(cols).odd.map(x => h('col', { 'data-odd': x }))), h('thead', head), h('tbody', body), foot ? h('tfoot', foot) : null));

  // ── the table: one row a crop, one height; weeks that follow each other are one bar, deeper the nearer a week is to the crop's best ──
  function table(m, cols, rows, fig) {
    const cash$ = dollars(), say = (text, n) => (fit ? tight(text, n) : text), { odd } = monthsOf(cols);
    const next = ORDERS[(ORDERS.indexOf(order) + 1) % ORDERS.length];
    // the table is drawn afresh at a click: a keyboard keeps its place on the button
    const sortBtn = h('button.np-fc-sort', { type: 'button', id: 'hvSort', dataset: { hook: 'fc-sort', order }, title: `${ORDER_SAYS[order]}. Click for ${ORDER_SAYS[next].toLowerCase()}`, 'aria-label': `Season: ${ORDER_SAYS[order]}. Click for ${ORDER_SAYS[next].toLowerCase()}`,
      onclick: () => { order = next; render(); } }, order === 'name' ? 'A to Z' : 'Season', order === 'low' ? P.icon('up') : null);
    const crops = c => F.cropCount(rows.filter(r => F.sum(r.days, c.i0, c.i1) > 1e-9)), worth = (from, to) => rows.reduce((n, r) => n + F.sum(r.value, from, to), 0), some = group !== 'all' || !!query.trim();
    // with only some crops shown, the hill, the months and the weeks are all of those crops
    const kinds = some ? fig.byKind.map(k => { const own = rows.filter(r => r.group === k.g); return { ...k, worth: own.reduce((n, r) => n + r.worth, 0), cols: cols.map(c => own.reduce((n, r) => n + F.sum(r.value, c.i0, c.i1), 0)) }; }).filter(k => k.worth >= 1) : fig.byKind;
    const seen = some ? kinds.reduce((n, k) => n + k.worth, 0) : fig.season, hilly = kinds.length > 0 && cols.length > 1;   // one column has no way from one height to the next
    const monthWorth = c => { const a = new Date(c.start.getFullYear(), c.start.getMonth(), 1), n = worth(Math.max(0, m.index(a)), Math.min(m.days - 1, m.index(new Date(a.getFullYear(), a.getMonth() + 1, 0)))); return n >= 1000 ? `$${inThousands(n)}k` : cash(n); };
    const head = h('tr',
      h('th.np-fc-name', { scope: 'col', 'aria-label': 'Crop' }, h('div.np-fc-lead', { id: 'hvFigs', dataset: { hook: 'fc-figs', use: fig.marked ? m.use : '' } },
        h('p', { title: GROSS, dataset: { hook: 'fc-fig', fig: 'season' } }, h('b', { dataset: { hook: 'fc-season-total' } }, money(seen)), `${some ? ` of ${money(fig.season)}` : ''} projected revenue${fig.worthSays ? ' · ' + fig.worthSays : ''}`),
        kinds.map(k => h('p', { dataset: { hook: 'fc-fig', fig: 'kind', kind: k.g } }, h('i', { dataset: { kind: k.g } }), h('span', k.name + ' '), h('b', money(k.worth)))),
        h('div.np-fc-doubts', doubts(m)))),
      h('th.np-fc-total', { scope: 'col', 'aria-sort': order === 'high' ? 'descending' : order === 'low' ? 'ascending' : 'none' }, sortBtn),
      weekHeads(m, cols, kinds, (c, n) => `${money(n)}, ${num(crops(c))} crop${crops(c) === 1 ? '' : 's'}`, hilly ? { hill: revenueHill(cols, kinds, seen), month: monthWorth } : {}));
    const body = [], none = gapsNow().rows, shown = m.use === 'personal' ? new Map() : none;
    /** A line: a figure a column, in its own unit or in dollars. The figure in full is in its title. A figure that holds for several weeks stands once, in their middle. */
    const lineOf = (cls, label, sum, values, { row = null, best, unit = null, part, group: g, gaps } = {}) => {
      const each = cols.map(c => { const v = F.sum(values, c.i0, c.i1), text = cash$ ? cash(v) : qty(v, unit && unit.unit); return { v, text: say(text, cash$ ? v : F.shown(v)), full: cash$ ? money(v) : unit ? F.amount(v, unit.unit, unit.group) : text }; });
      const peak = best != null ? best : Math.max(0, ...each.map(x => x.v)), name = row && row.key ? UI.cropName(row.name) : '';
      return h('tr' + cls, label, sum, weekCells(cols, each, (c, k) => {
        const { v, text, full } = each[k], gap = gaps && !text && gaps.find(x => x.from <= c.end && x.to >= c.start);
        const press = gap ? () => planGap(gap) : gaps && !text ? () => planGap(gaps[0]) : row && row.key ? () => sources(row, c, part) : null;
        return { part: peak > 0 ? Math.max(0, v / peak) : 0, kind: text && row !== null ? g : null, press, dataset: row && row.key ? { hook: 'fc-period', from: E.d2s(c.start), to: E.d2s(c.end), ...(gap ? { gap: E.d2s(gap.from) } : {}) } : null,
          title: gap ? `No ${row.name.toLowerCase()}, ${UI.span(gap.from, gap.to)}: press to plan it` : name ? `${name}, ${colTitle(c)}: ${full}` : text ? `${colTitle(c)}: ${full}` : null };
      }, { monthly: !fit }));
    };
    const sumCell = (inside, more = {}) => h('td.np-fc-total', more, inside);
    const VARIETY = {};   // a line in color that opens nothing of its own
    function cropLines(row, g, gaps) {
      const many = row.varieties.length > 1 || (row.varieties.length === 1 && !!row.varieties[0].id), isOpen = opened.has(row.key), name = UI.cropName(row.name), gap = gaps && gaps[0];
      const more = h('button.np-fc-dots', { type: 'button', 'aria-label': `More for ${row.name}`, 'aria-haspopup': 'true', 'aria-expanded': 'false', dataset: { hook: 'fc-more', crop: row.cropId, thing: row.thing || '' }, onclick: e => openRow(e.currentTarget, row, { gaps, many }) }, P.icon('more'));
      const wants = gap && root.LRFKitchensPage ? root.LRFKitchensPage.askedFor(row.key) : null;   // said on a crop with weeks to fill, where it is the reason to fill them
      const label = h('td.np-fc-name', h('div',
        h('button.np-fc-crop', { type: 'button', dataset: { hook: 'fc-name' }, 'aria-expanded': many && !gap ? String(isOpen) : null, title: gap ? `Plan ${row.name.toLowerCase()} for its weeks to fill` : many ? `${isOpen ? 'Hide' : 'Show'} the varieties` : name !== row.name ? row.name : null, onclick: gap ? () => planGap(gap) : many ? () => toggle(row) : e => openRow(e.currentTarget, row, { gaps, many }) },
          root.LRFThumbs.el({ cropId: row.cropId, color: row.color, label: row.name, size: 24 }), h('span', name)), more,
        wants ? h('button.np-fc-by', { type: 'button', 'data-asked': true, dataset: { hook: 'fc-asked-by', kitchen: wants.id }, title: `${wants.name} asks for it`, onclick: () => root.LRFKitchensPage.open(wants.id) }, 'Asked') : null,
        gap && gap.offer ? h('button.np-fc-by', { type: 'button', dataset: { hook: 'fc-sow-by', sow: E.d2s(gap.offer.sow) }, title: `None ${UI.span(gap.from, gap.to)}. ${UI.bedSaid(App.bedLabel(gap.offer.bed))} is open: about ${F.amount(gap.offer.week, gap.offer.unit, row.group)} a week, ${money(gap.offer.worth)} in all`, onclick: () => planGap(gap) }, h('span', 'Sow by '), h('b', day(gap.offer.sow))) : gap && gap.why && !wants ? h('button.np-fc-by', { type: 'button', 'data-why': true, 'aria-haspopup': 'true', 'aria-expanded': 'false', dataset: { hook: 'fc-see-why' }, title: gap.why, onclick: e => openRow(e.currentTarget, row, { gaps, many }) }, 'See why') : null));
      // with stock carried in from the year before, the crop's line is the year's own and the carried stock is the line under it
      const carry = carries(m, row), cut = carry ? row.carriedTotal : 0, cutWorth = carry ? row.carriedWorth : 0;
      const whole = series === 'picked' && m.keeps ? row.pickedTotal : row.total - cut, worth = row.worth - cutWorth, press = gap ? { onclick: () => planGap(gap) } : {};
      const season = cash$ ? sumCell(h('b', money(worth)), { title: `${whole > 1e-9 ? F.amount(whole, row.unit, row.group) : '—'} to sell over the season`, ...press })
        : sumCell(whole > 1e-9 ? amount(whole, row.unit, row.group) : '—', { title: `${money(worth)} at its own price${row.keeps ? ` · keeps ${num(row.keeps, 1)} week${row.keeps === 1 ? '' : 's'} after picking` : ''}`, ...press });
      const best = Math.max(0, ...cols.map(c => F.sum(seriesOf(m, row), c.i0, c.i1)));
      const tr = lineOf('.np-fc-row', label, season, ownOf(m, row), { row, best: carry ? best : null, unit: row, part: carry ? 'own' : undefined, group: g, gaps });
      Object.assign(tr.dataset, { hook: 'fc-row', crop: row.cropId, group: g, ...(row.thing ? { thing: row.thing } : {}), ...(gap ? { none: '' } : {}) });   // another thing the crop sells: a row of its own, in its own unit
      body.push(tr);
      const under = (data, words, title, sum, values, part) => { const el = lineOf('.np-fc-var', h('td.np-fc-name', { title }, words), sumCell(sum), values, { row: part ? row : VARIETY, best, unit: row, part, group: g }); Object.assign(el.dataset, { ...data, crop: row.cropId }); body.push(el); };
      if (carry) under({ hook: 'fc-carried' }, `Carried in from ${(row.carriedFrom.length ? row.carriedFrom : [m.year - 1]).join(' and ')}`, `${row.name}: picked before Jan 1 and still to sell`, cash$ ? h('b', money(row.carriedWorth)) : amount(row.carriedTotal, row.unit, row.group), carriedOf(row), 'carried');
      if (many && isOpen) for (const v of row.varieties) { const vc = carries(m, v); under({ hook: 'fc-variety' }, v.name, v.name, cash$ ? h('b', money(v.worth - (vc ? v.carriedWorth : 0))) : amount(v.total - (vc ? v.carriedTotal : 0), row.unit, row.group), ownOf(m, v)); }
    }
    const heading = (words, data, none) => body.push(h('tr.np-fc-group', { 'data-none': none, dataset: data }, h('th', { colSpan: 2, scope: 'rowgroup' }, words), h('td', { colSpan: cols.length })));
    const short = rows.filter(r => shown.has(r.key));
    if (short.length) {
      heading('Weeks to fill', { hook: 'fc-none' }, true);
      for (const row of short.sort(root.LRFWeeksToFill.bySowing(shown))) cropLines(row, row.group, shown.get(row.key));
    }
    for (const [g, , long] of F.GROUPS) {
      const part = rows.filter(r => r.group === g), listed = ordered(part.filter(r => !shown.has(r.key)));
      // in dollars every kind adds up; in amounts trays add up, and so do stems, and pounds and heads and bunches do not
      const adds = cash$ ? part.length > 0 : g !== 'produce' && part.length > 1;
      if (!listed.length && !adds) continue;
      heading(long, { hook: 'fc-group', group: g });
      for (const row of listed) cropLines(row, g);
      if (!adds) continue;
      const all = new Float64Array(m.days);
      for (const r of part.filter(r => cash$ || g !== 'flower' || F.inStems(r))) { const src = seriesOf(m, r); for (let k = 0; k < m.days; k++) all[k] += src[k]; }
      const word = cash$ ? { produce: 'All vegetables', micro: 'All microgreens', flower: 'All flowers' }[g] : g === 'micro' ? 'All trays' : 'All stems';
      const tr = lineOf('.np-fc-sum', h('td.np-fc-name', word), sumCell(h('b', cash$ ? money(part.reduce((n, r) => n + r.worth, 0)) : num(F.shown(F.sum(all, 0, m.days - 1))))), all, { unit: cash$ ? null : { unit: g === 'micro' ? 'tray' : 'stem', group: g } });
      Object.assign(tr.dataset, { hook: 'fc-kind-total', group: g });
      body.push(tr);
    }
    return sheet('What each crop gives', { 'data-fit': fit, 'data-hill': hilly, dataset: { hook: 'fc-table', measure, fit: fit ? 'season' : '', grain } }, cols, head, body, null);
  }
  // ── Asked: what is left to sell once restaurants have what they asked for ──
  /** A crop as Asked shows it: what is left in each week, what is asked and still open in dollars, and its short weeks. */
  function leftOf(cols, row, ask) {
    const weeks = cols.map(c => {
      const w = ask && ask.weeks.get(c.key), have = w ? w.have : F.sum(row.days, c.i0, c.i1), worth = F.sum(row.value, c.i0, c.i1), n = w ? w.asked : 0;
      return { have, asked: n, missing: w ? w.missing : 0, left: Math.max(0, have - n), sold: have > 1e-9 ? worth * Math.min(1, n / have) : 0, worth };
    });
    const short = ask ? root.LRFAsked.shorts(ask) : [], sold = weeks.reduce((n, w) => n + w.sold, 0);
    return { row, ask, weeks, short, missing: weeks.reduce((n, w) => n + w.missing, 0), sold, open: Math.max(0, row.worth - sold) };
  }
  /** The crops of Asked: those with short weeks, the first to sow leading, and every other one there is something to sell of, most still open first. */
  function askedRows(m, cols) {
    const led = asked(), gaps = gapsNow().rows, rows = m.rows.filter(r => r.total > 0).map(r => leftOf(cols, r, led.rows.get(r.key)));
    for (const [key, ask] of led.rows) if (!rows.some(x => x.row.key === key)) rows.push(leftOf(cols, ask.row, ask));
    for (const x of rows) {
      const run = x.short[0], one = x.ask && x.ask.varieties.size === 1 ? [...x.ask.varieties][0] : '';
      // the day to sow is worked out for the weeks to fill; it holds here where those are the short weeks, and the variety is the one asked for
      const gap = run && (gaps.get(x.row.key) || []).find(g => g.offer && g.from <= run.to && g.to >= run.from && (!one || g.offer.varietyId === one));
      x.offer = gap ? gap.offer : null;
      x.variety = one || (gap ? gap.offer.varietyId : '');
    }
    const at = x => (x.offer ? +x.offer.sow : 9e15 + +x.short[0].from);
    return { led, short: rows.filter(x => x.short.length).sort((a, b) => at(a) - at(b)), rest: rows.filter(x => !x.short.length).sort((a, b) => b.open - a.open) };
  }
  /** Successions with the crop, its first short weeks, what is missing in the worst of them, and the variety asked for. */
  function planShort(x) {
    const run = x.short[0];
    if (!plannable(x.row)) { whoAsked(x, E.d2s(F.monday(run.from))); return; }
    App.openAhead({ mode: 'succession', by: 'amount', cropId: x.row.cropId, thing: x.row.thing || '', varietyId: x.variety || undefined, bedId: x.offer ? x.offer.bed.id : undefined,
      from: E.d2s(run.from), to: E.d2s(run.to), want: Number(run.most.toFixed(2)) });
  }
  const whoAsked = (x, week) => openBuyerDemand(x.row, week);
  const whoSays = x => (x.ask ? `Asked for by ${[...x.ask.who].join(', ')}` : 'No restaurant has asked for it');
  const missingSays = x => `${F.amount(x.missing, x.row.unit, x.row.group).split(' ')[0]} short`;
  function askedTable(m, cols) {
    const { led, short, rest } = askedRows(m, cols), all = [...short, ...rest], sold = all.reduce((n, x) => n + x.sold, 0), whole = all.reduce((n, x) => n + x.row.worth, 0);
    const of = pick => cols.map((c, k) => all.reduce((n, x) => n + pick(x.weeks[k]), 0)), soldBy = of(w => w.sold), openBy = of(w => w.worth - w.sold);
    const head = h('tr',
      h('th.np-fc-name', { scope: 'col', 'aria-label': 'Crop' }, h('div.np-fc-lead', { id: 'hvFigs', dataset: { hook: 'fc-figs' } },
        h('p', { title: GROSS, dataset: { hook: 'fc-fig', fig: 'season' } }, h('b', money(sold)), ` asked of ${money(whole)}`), kitchens.trouble ? h('p', { role: 'status' }, kitchens.trouble) : null)),
      h('th.np-fc-ask', { scope: 'col' }, 'A week'), h('th.np-fc-total', { scope: 'col' }, 'Still open'),
      weekHeads(m, cols, [{ g: 'asked', cols: soldBy }, { g: 'open', cols: openBy }], (c, n, k) => `${money(soldBy[k])} asked of ${money(n)}`));
    const body = [], heading = (words, none) => body.push(h('tr.np-fc-group', { 'data-none': none }, h('th', { colSpan: 3, scope: 'rowgroup' }, words), h('td', { colSpan: cols.length })));
    const line = x => {
      const { row } = x, name = UI.cropName(row.name), isShort = x.short.length > 0, peak = Math.max(...x.weeks.map(w => w.left)), go = isShort ? () => planShort(x) : null, first = x.ask ? [...x.ask.weeks.keys()].sort()[0] : thisWeek(m).key, whole = n => F.sendShown(n, row.unit), cells = x.weeks.map(w => ({ text: w.missing ? '' : tight(whole(w.left) ? num(whole(w.left), whole(w.left) < 10 ? 1 : 0) : w.asked ? '0' : '', w.left) }));
      body.push(h('tr.np-fc-row', { 'data-none': isShort, dataset: { hook: 'fc-asked-row', crop: row.cropId, ...(row.thing ? { thing: row.thing } : {}) } },
        h('td.np-fc-name', h('div', h('button.np-fc-crop', { type: 'button', dataset: { hook: 'fc-name' }, title: whoSays(x), onclick: go || (() => whoAsked(x, first)) }, root.LRFThumbs.el({ cropId: row.cropId, color: row.color, label: row.name, size: 24 }), h('span', UI.cropName(row.name))),
          isShort ? h('button.np-fc-by', { type: 'button', dataset: { hook: 'fc-short-go' }, title: x.short.map(s => `${UI.span(s.from, s.to)}: up to ${F.amount(s.most, row.unit, row.group)} short in a week`).join('. '), onclick: go }, x.offer ? [h('span', 'Sow by '), h('b', day(x.offer.sow))] : plannable(row) ? 'Plan it' : 'Who asked') : null)),
        h('td.np-fc-ask', { title: whoSays(x), onclick: go }, x.ask ? amount(x.ask.week, row.unit, row.group) : null),
        h('td.np-fc-total', { onclick: go, title: isShort ? `${money(x.open)} still open` : null }, h('b', isShort ? missingSays(x) : money(x.open))),
        weekCells(cols, cells, (c, k) => {
          const w = x.weeks[k], { text } = cells[k];
          return { part: peak > 0 ? w.left / peak : 0, kind: text ? row.group : null, dataset: { hook: 'fc-asked-week', week: c.key }, press: w.missing ? go : () => whoAsked(x, c.key),
            title: `${name}, ${colTitle(c)}: ${w.asked ? `${F.amount(w.asked, row.unit, row.group)} asked of ${F.amount(w.have, row.unit, row.group)}` : w.have > 1e-9 ? `${F.amount(w.have, row.unit, row.group)}, none asked for` : 'none'}` };
        })));
    };
    if (short.length) { heading('Weeks short', true); short.forEach(line); }
    for (const [g, , long] of F.GROUPS) {
      const part = rest.filter(x => x.row.group === g);
      if (part.length) { heading(long); part.forEach(line); }
    }
    const { odd } = monthsOf(cols), foot = h('tr', h('td.np-fc-name', { title: GROSS }, 'Still open'), h('td.np-fc-ask'), h('td.np-fc-total', h('b', money(whole - sold))),
      openBy.map((n, k) => h('td.np-fc-c', { 'data-odd': odd[k], title: n >= 1 ? `${colTitle(cols[k])}: ${money(n)}` : null }, tight(cash(n), n))));
    return sheet('What restaurants have asked for', { 'data-fit': true, 'data-lead': 'asked', dataset: { hook: 'fc-asked', kitchens: String(led.unread.length) } }, cols, head, body, foot, 3);
  }
  // ── Picked: what came out of the ground against its forecast, and what to do about a crop that is off ──
  const LEFT_KEY = 'lrf-forecast-left';   // the cards closed on this browser, each until another week of its crop is over
  const leftAlone = () => { try { return JSON.parse(root.localStorage.getItem(LEFT_KEY)) || []; } catch (_) { return []; } };
  const cardKey = x => [x.row.key, x.advice.what, x.weeks.filter(w => w.compared).at(-1).key].join('|');
  function leaveAlone(x) {
    const live = new Set(picked().rows.filter(y => y.advice).map(cardKey));
    try { root.localStorage.setItem(LEFT_KEY, JSON.stringify([...leftAlone().filter(key => live.has(key)), cardKey(x)])); } catch (_) { /* a browser that keeps nothing shows the card again */ }
    render();
  }
  /** The bed that would make good what a crop is short, or null: worked out once for each plan and day. */
  function sowFor(x) {
    const { sow, today } = picked();
    if (!sow.has(x.row.key)) sow.set(x.row.key, root.LRFSuccession.sowMore(App.seenEngine(), x.row, { today, want: x.advice.missing, model: model('commercial') }));
    return sow.get(x.row.key);
  }
  /** A yield with its unit, as the crop's page says it: "0.75 lb a foot", "2 heads a plant", and "a week" where it is a week's picking. */
  function yieldSays(row, value, bare) {
    const eng = App.state.engine, { basis, pattern } = eng.harvestFor(row.cropId), said = num(value, 3);
    return bare ? said : `${said} ${F.unitWord(value, row.unit, row.group) || 'each'} a ${basis === 'ft' ? 'foot' : 'plant'}${pattern === 'weekly' ? ' a week' : ''}`;
  }
  const lowerTo = x => `${yieldSays(x.row, x.advice.yield.value, true)} to ${yieldSays(x.row, x.advice.to)}`;
  function lower(x) {
    const { yield: at, to } = x.advice;
    return App.setYield(at.kind, at.id, at.env, to, `${UI.cropName(x.row.name)}: yield ${lowerTo(x)}, as picked`);
  }
  /** Successions with the crop and what is missing a week, from the day the open bed would be picked. */
  function planMore(x, bed) {
    App.openAhead({ mode: 'succession', by: 'amount', cropId: x.row.cropId, thing: x.row.thing || '', varietyId: bed.varietyId || undefined, bedId: bed.bed.id, from: E.d2s(bed.firstPick), to: E.d2s(bed.lastPick), want: Number(x.advice.missing.toFixed(2)) });
  }
  /** What a crop that is off asks for: { said, lead, note, words, press }, or null where nothing can be done about it. */
  function doFor(x) {
    const { row, advice } = x, off = `${num(Math.abs(advice.off) * 100)}% ${advice.off < 0 ? 'under' : 'over'}`, every = `${off}, every week`;
    if (advice.what === 'plan') {
      const bed = plannable(row) ? sowFor(x) : null, today = App.today();
      return bed && { said: `${off} its forecast last week`, lead: `Sow ${num(bed.ft)} ft ${E.d2s(bed.sow) <= today ? 'now' : `on ${day(bed.sow)}`}`, note: `${F.amount(bed.units, row.unit, row.group)} more, from ${day(bed.firstPick)}`, words: 'Plan it', press: () => planMore(x, bed) };
    }
    if (advice.what === 'offer') {
      const more = `${F.sendAmount(advice.more, row.unit, row.group)} more a week`, until = `to ${day(advice.until)}`;
      return { said: every, lead: `Offer ${more}`, note: `${money(advice.worth)} a week, ${until}`, words: 'Offer it', press: () => share(`More than forecast: ${UI.cropName(row.name)}, ${more} ${until}`) };
    }
    if (!advice.yield) return { said: every, lead: 'Check its yield', note: 'Its page shows what the forecast rests on', words: 'Open it', press: () => root.LRFCropView.open(row.cropId) };
    return { said: every, lead: lowerTo(x), note: advice.rest.now >= 1 ? `What is left comes down to ${money(advice.rest.then)}` : 'Nothing is left to pick this year', words: 'Lower it', press: () => lower(x) };
  }
  const CARDS = () => (onPhone() ? 1 : 3);
  /** The cards of Picked: the most dollars off of each kind, to sow, to lower and to offer, and then of any. A card closed gives its place to the next. */
  function cards() {
    const shut = new Set(leftAlone()), out = [], lost = x => Math.abs(x.picked - x.forecast) * x.price, open = picked().rows.filter(x => x.advice && !shut.has(cardKey(x))).sort((a, b) => lost(b) - lost(a));
    const deal = list => {
      for (const x of list) {
        const act = out.length < CARDS() && !out.some(y => y.x === x) && doFor(x);
        if (act) { out.push({ x, act }); return true; }
      }
      return false;
    };
    for (const what of ['plan', 'lower', 'offer']) deal(open.filter(x => x.advice.what === what));
    while (deal(open));
    return out.map(({ x, act }) => {
      const { row } = x, name = UI.cropName(row.name), shutKey = P.key('', () => leaveAlone(x), { icon: 'close', look: 'quiet', label: `Leave ${name} as it is` }), key = P.key(act.words, act.press, { look: x.advice.what === 'plan' || onPhone() ? 'go' : 'pale' });
      shutKey.id = `hvCardShut-${row.key}`;
      key.id = `hvCardDo-${row.key}`;
      shutKey.dataset.hook = 'fc-card-shut';
      key.dataset.hook = 'fc-card-do';
      const card = P.card({ body: h('div.np-fc-of', P.tile({ cropId: row.cropId, color: row.color, label: row.name }, true), h('p', h('b', name), h('small', { 'data-over': x.advice.off > 0 }, act.said)), shutKey), foot: { lead: act.lead, note: act.note, keys: key } });
      card.dataset.hook = 'fc-card';
      card.dataset.what = x.advice.what;
      card.setAttribute('aria-label', name);
      return card;
    });
  }
  const offSays = off => (Math.round(off * 100) ? `${off > 0 ? '+' : '−'}${num(Math.abs(off) * 100)}%` : '0%');
  const offMark = x => (x.off == null ? null : h('b.np-fc-off', { 'data-way': x.off <= -root.LRFPicked.OFF ? 'under' : x.off >= root.LRFPicked.OFF ? 'over' : null, title: `${F.amount(x.picked, x.row.unit, x.row.group)} picked of ${F.amount(x.forecast, x.row.unit, x.row.group)} forecast` }, offSays(x.off)));
  /** The crops that are off lead, as their cards do; then every other one, the most revenue first. */
  const pickedRows = () => picked().rows.slice().sort((a, b) => !!b.advice - !!a.advice || (b.off != null) - (a.off != null) || b.row.worth - a.row.worth);
  function pickedTable(m, cols) {
    const led = picked(), at = new Map(cols.map((c, k) => [c.key, k])), of = f => { const out = cols.map(() => 0); for (const x of led.rows) for (const w of x.weeks) if (at.has(w.key)) out[at.get(w.key)] += Math.max(0, f(w)) * x.price; return out; };
    const got = of(w => (w.recorded ? w.picked : 0)), under = of(w => (w.compared ? w.forecast - w.picked : 0)), still = of(w => (w.over ? 0 : w.forecast - w.picked));
    const head = h('tr',
      h('th.np-fc-name', { scope: 'col', 'aria-label': 'Crop' }, h('div.np-fc-lead', { id: 'hvFigs', dataset: { hook: 'fc-figs' } }, h('p', { title: `The weeks that are over and have a harvest recorded. ${GROSS}`, dataset: { hook: 'fc-fig', fig: 'season' } }, h('b', money(led.picked)), ` of ${money(led.forecast)} forecast`))),
      h('th.np-fc-ask', { scope: 'col' }, 'Off by'), h('th.np-fc-total', { scope: 'col' }, 'Still to come'),
      weekHeads(m, cols, [{ g: 'picked', cols: got }, { g: 'under', cols: under }, { g: 'still', cols: still }], (c, n, k) => (got[k] >= 1 ? `${money(got[k])} picked of ${money(n)}` : `${money(n)} to come`)));
    const tenths = cols.length <= 28;   // in a longer season a week is too narrow for them beside the next week's figure, and is rounded down like the rest
    const body = pickedRows().map(x => {
      const { row } = x, name = UI.cropName(row.name), seen = cols.map(c => x.weeks.find(w => w.key === c.key)), last = x.weeks.filter(w => w.recorded).at(-1), say = n => (n > 1e-9 ? tight(F.shown(n) >= 1 && !tenths ? num(Math.floor(F.shown(n))) : F.shown(n) ? num(F.shown(n), 1) : '<0.1', n) : '');
      const cells = seen.map(w => (w.recorded ? { text: say(w.picked) || '0', own: true } : { text: w.over ? '' : say(w.forecast) }));
      const press = last ? () => recordedHarvest(last.key) : () => root.LRFCropView.open(row.cropId);
      return h('tr.np-fc-row', { dataset: { hook: 'fc-picked-row', crop: row.cropId, ...(row.thing ? { thing: row.thing } : {}) } },
        h('td.np-fc-name', h('div', h('button.np-fc-crop', { type: 'button', dataset: { hook: 'fc-name' }, title: last ? 'What was picked' : null, onclick: press }, root.LRFThumbs.el({ cropId: row.cropId, color: row.color, label: row.name, size: 24 }), h('span', UI.cropName(row.name))))),
        h('td.np-fc-ask', offMark(x)), h('td.np-fc-total', x.left > 1e-9 ? amount(x.left, row.unit, row.group) : null),
        weekCells(cols, cells, (c, k) => {
          const w = seen[k], low = w.compared && w.forecast >= root.LRFPicked.LEAST && w.off <= -root.LRFPicked.OFF, whole = F.amount(w.forecast, row.unit, row.group), said = w.recorded ? `${F.amount(w.picked, row.unit, row.group)} picked${w.over ? '' : ' so far'} of ${whole} forecast` : w.forecast > 1e-9 ? `${whole} forecast${w.over ? ', none recorded' : ''}` : 'none';
          return { part: w.recorded ? 1 : 0, kind: cells[k].text ? row.group : null, low, dataset: { hook: 'fc-picked-week', week: c.key, ...(w.recorded ? {} : { ahead: '' }) }, press: w.recorded ? () => recordedHarvest(c.key) : w.forecast > 1e-9 ? () => sources(row, c, null, { picked: true }) : null, title: `${name}, ${colTitle(c)}: ${said}` };
        }, { steps: true }));
    });
    const table$ = sheet('What was picked against its forecast', { 'data-fit': true, 'data-lead': 'picked', dataset: { hook: 'fc-picked' } }, cols, head, body, null, 3), todo = cards();
    return todo.length ? h('div.np-fc-beside', table$, h('div.np-fc-do', { role: 'group', 'aria-label': 'Crops off their forecast' }, todo)) : table$;
  }
  function pickedPhone() {
    const led = picked(), todo = cards();
    return [
      P.phoneHead('Forecast', { back: toMore, note: h('span', { title: GROSS, dataset: { hook: 'fc-worth' } }, `${money(led.picked)} of ${money(led.forecast)} forecast`) }),
      h('div.np-fc-sides', sides()), todo,
      h('section.np-fc-every', { dataset: { hook: 'fc-every' } }, h('h2', 'Every crop'), h('ul', pickedRows().map(x => h('li', { dataset: { hook: 'fc-crop-line', crop: x.row.cropId } },
        root.LRFThumbs.el({ cropId: x.row.cropId, color: x.row.color, label: x.row.name, size: 32 }), h('span', h('b', UI.cropName(x.row.name)), h('small', x.off == null ? `${F.amount(x.left, x.row.unit, x.row.group)} to come` : `${num(F.shown(x.picked), 1)} of ${F.amount(x.forecast, x.row.unit, x.row.group)}`)), offMark(x)))))];
  }
  /** On a phone the page is opened from More. */
  const toMore = () => root.LRFPhoneBar.open();
  /** The top of Look back and of Sold on a phone: the page's own, or, where one crop is open, the way back to them all. */
  function backPhone(Back) {
    return Back.opened() ? P.phoneHead('All crops', { back: () => { Back.close(); render(); } }) : [P.phoneHead('Forecast', { back: toMore }), sidesRow()];
  }
  /** A crop the planner sorted wrongly is moved by hand, and stays moved. */
  function moveCrop(row, to) {
    const groups = { ...((App.state.plan.lrfNext || {}).groups || {}) };
    groups[row.cropId] = to;
    if (App.setOwn('groups', groups, `${row.name} listed with ${to === 'flower' ? 'flowers' : 'vegetables'}`)) UI.toast(`${row.name} is listed with ${to === 'flower' ? 'flowers' : 'vegetables'}.`, { label: 'Undo', run: App.undo });
  }
  // ── "?": how the forecast is worked out, in the glossary's words ──
  function lead(m, marked) {
    const b = text => h('b', text);
    return h('div.fc-lead', { id: 'hvLead', hidden: true, dataset: { hook: 'fc-lead' } },
      h('p', b('How the forecast is worked out'), h('br'), 'Amount = plants (or bed-feet, or trays) × marketable yield × sold share.'),
      h('p', b('When it lands'), ' follows each crop’s harvest pattern:', h('br'), 'Gradually: a week’s picking, every week of its harvest window.', h('br'), 'Clear: all of it on the day it is ready.', h('br'), 'On demand: spread evenly over its harvest window.'),
      h('p', 'Each crop is in the unit it is sold in. A live tray counts whole on the Monday it is due.'),
      canPick() ? h('p', b('Picked'), ' compares only weeks that are over and have a harvest of the crop recorded. Record what is for sale, on the bed it came from: what the house eats is in neither figure.') : null,
      onSold() ? h('p', b('Sold'), ` sets each crop’s sales of last year, in dollars, beside what this year’s plan has to sell at its prices. What sold is the least that was wanted: kitchens could only buy what there was. A difference under $${root.LRFSoldLast.NEAR} is left aside. A higher price also reads as more to sell.`) : null,
      onBack() ? h('p', b('Look back'), ` sets each week’s picking beside what was forecast one to seven weeks before. A week is good from ${Math.round(root.LRFLookBack.GOOD * 100)}% of its forecast on. A crop can be promised as far ahead as at least ${Math.round(root.LRFLookBack.MOST * 100)}% of its weeks were good, at that distance and each nearer one.`) : null,
      h('p', b('Know this.'), ' Days to harvest are the same in every month, so an early or late planting is forecast as if it were midsummer. Read the ends of the season as optimistic.'),
      h('p', 'Change a figure on Crops. Click a figure to see its plantings.'),
      marked ? h('p', { id: 'hvOwnNote' }, `${num(marked)} planting${marked === 1 ? ' is' : 's are'} marked for personal use. ${marked === 1 ? 'It is' : 'They are'} picked and counted like any other, ${m.use === 'commercial' ? 'and left out of this page while it shows Commercial' : m.use === 'personal' ? 'and this page shows only those' : 'so the quantities here include them'}; revenue, and “Send a list”, count only what is grown to sell.`) : null);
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

  // ── the head ──
  /** Every way to show the table: under one key, and standing open in the head where a screen is wide enough for them all. */
  function showing(m, marked, wk) {
    const press = (on, words, data, run, more = {}) => h('button', { type: 'button', 'aria-pressed': String(on), ...more, dataset: data, onclick: run }, words);
    const set = (name, data, ...inside) => h('div.np-seg', { role: 'group', 'aria-label': name, ...data }, inside);
    const by = (value, words) => press(!fit && grain === value, words, { hvGrain: value, hook: 'fc-by-choice' }, () => { grain = value; fit = false; render(); });
    const kind = (value, words, n) => press(group === value, [words, ' ', h('small', num(n))], { hvGroup: value, hook: 'fc-filter' }, () => { group = value; render(); });
    const live = m.rows.filter(r => r.total > 0), search = h('input', { type: 'search', id: 'hvSearch', placeholder: 'Find a crop', value: query, autocomplete: 'off', 'aria-label': 'Find a crop or variety' });
    search.addEventListener('input', () => { query = search.value; redrawTyping(search); });
    const step = (days, sign, words, id) => { const key = P.key('', () => App.setDate(E.addDays(App.state.date, days)), { icon: sign, label: words }); key.id = id; return key; };
    return [
      set('Show by', { dataset: { hook: 'fc-by' } },
        press(fit, 'Whole season', { hvGrain: 'season', hook: 'fc-season-btn' }, () => { fit = true; grain = 'week'; render(); }, { id: 'hvSeason', title: 'Every week of the season on one screen' }), by('day', 'Days'), by('week', 'Weeks'), by('month', 'Months')),
      set('Show as', { dataset: { hook: 'fc-measure' } },
        [['amounts', 'Amounts', 'Each crop in the unit it is sold in'], ['dollars', 'Dollars', 'Revenue by crop, at its price, with each kind’s total']].map(([value, words, title]) => press(measure === value, words, { measure: value }, () => { measure = value; render(); }, { title }))),
      m.keeps ? set('What to count', { title: dollars() ? 'Dollars are always what there is to sell. Choose Amounts to see what is picked.' : 'Some crops keep after picking. To sell: what there is each week, drawn down over the weeks it keeps. As picked: what comes out of the ground.' },
        [['days', 'To sell'], ['picked', 'As picked']].map(([value, words]) => press(dollars() ? value === 'days' : series === value, words, { hvSeries: value }, () => { series = value; render(); }, { disabled: dollars() }))) : null,
      marked ? set('Grown for', { id: 'hvUse', title: 'Everything that is picked, only what is grown to sell, or only what is marked for personal use. Revenue and the list to send count what is grown to sell.' },
        USES.map(([value, words]) => press(m.use === value, words, { hvUse: value }, () => { use = value; render(); }))) : null,
      set('Which kinds', {}, kind('all', 'All', F.cropCount(live)), F.GROUPS.map(([g, name]) => [g, name, F.cropCount(live.filter(r => r.group === g))]).filter(x => x[2] || group === x[0]).map(x => kind(...x))),
      h('div.np-fc-find', search, h('span', step(-7, 'left', 'Back one week', 'hvPrev'), h('b', { id: 'hvWeek' }, `Week of ${day(wk.start)}`), step(7, 'right', 'Forward one week', 'hvNext')))];
  }
  /** Picked and Asked are always the whole season by the week; To sell comes back as it was left. */
  function turnTo(value) {
    if (value === page && (turned || value === 'yields')) return;
    turned = true;
    if (page === 'sell') before = { fit, grain };
    page = value;
    root.LRFLookBackPage.close();
    root.LRFSoldPage.close();
    if (value !== 'sell') { fit = true; grain = 'week'; } else if (before) ({ fit, grain } = before);
    render();
  }
  /** To sell, and each of the others where there is something to show in it. Null where To sell is all there is. */
  function sides() {
    const all = [['sell', 'To sell'], canPick() ? ['picked', 'Picked'] : null, canAsk() ? ['asked', 'Asked'] : null, askYields() ? ['yields', 'Your yields'] : null, root.LRFSoldPage.has() ? ['sold', 'Sold'] : null, root.LRFLookBackPage.has() ? ['back', 'Look back'] : null].filter(Boolean);
    return all.length > 1 ? P.segment('What to show', all, onYields() ? 'yields' : onAsked() ? 'asked' : onPicked() ? 'picked' : onSold() ? 'sold' : onBack() ? 'back' : 'sell', turnTo) : null;
  }
  const sidesRow = () => { const el = sides(); return el && h('div.np-fc-sides', el); };
  /** Where what was asked is read and agreed to: Kitchens, with how many of their plans are still to be agreed to; the saved orders where there are no chef links. */
  function kitchensKey() {
    const linked = !!root.LRFKitchensPage && chefShown(), n = asked().unread.length, key = P.key(linked ? 'Kitchens' : 'Buyer demand', linked ? () => root.LRFKitchensPage.open() : () => openBuyerDemand(), { look: 'white' });
    if (linked && n) key.append(h('b.np-fc-count', { title: `${num(n)} kitchen${n === 1 ? '' : 's'} asked for something that is not in your orders yet` }, num(n)));
    key.dataset.hook = 'fc-kitchens';
    return key;
  }
  /** What the table shows, in the key's own words. */
  const showsNow = () => [`${dollars() ? 'Dollars' : 'Amounts'} by ${fit ? 'week' : grain}`, group === 'all' ? '' : F.GROUPS.find(x => x[0] === group)[1], query.trim() ? `“${query.trim()}”` : ''].filter(Boolean).join(' · ');
  const WIDE = root.matchMedia('(min-width: 2400px)');
  const titleOf = d => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  let helpBtn = null;
  function drawHead(m, marked, wk) {
    if (!helpBtn) helpBtn = UI.help(helpText, () => $('hvWrap'), () => figNotes, { id: 'hvHelp', label: 'How the forecast is worked out' });
    helpBtn.dataset.hook = 'fc-help';
    const show = showing(m, marked, wk), showKey = P.key(showsNow(), () => setMenu(menu === 'show' ? '' : 'show'), { look: 'quiet' }), moreKey = P.key('', () => setMenu(menu === 'more' ? '' : 'more'), { look: 'quiet', icon: 'more', label: 'More' });
    showKey.append(P.icon('down'));
    showKey.id = 'hvShowKey'; showKey.dataset.hook = 'fc-show';
    moreKey.id = 'hvMoreKey'; moreKey.dataset.hook = 'fc-more-menu';
    const more = [line('Recorded harvest', 'What was picked, beside its forecast', () => recordedHarvest(), { id: 'hvRecorded', dataset: { hook: 'fc-recorded' } }),
      App.feature('restaurants') ? line('Buyer demand', 'What each buyer takes, week by week', () => openBuyerDemand(), { id: 'hvBuyers', dataset: { hook: 'fc-buyers' } }) : null,
      root.LRFSoldPage.books() ? line('Bring in last year’s sales', 'A file of its invoices, beside this year’s plan', () => root.LRFSoldPage.bringIn(), { dataset: { hook: 'fc-bring' } }) : null];
    const send = P.key('Send a list', () => share(), { look: 'pale' });
    send.id = 'hvShareBtn';
    const el = P.head([h('span', { id: 'hvTitle', dataset: { hook: 'fc-title' } }, titleOf(App.state.date)), P.pagesOf('harvest').length > 1 ? null : h('small', 'Forecast')], {
      keys: [onYields() ? null : onAsked() ? kitchensKey() : onPicked() || onSold() || onBack() ? null : WIDE.matches ? h('div.np-fc-show', { id: 'hvShow' }, show) : menuOf('show', showKey, show, '.np-fc-show'), helpBtn, menuOf('more', moreKey, more), sides(), send] });
    el.append(lead(m, marked));
    return el;
  }

  function render() {
    if (!App.state.ready || App.state.view !== 'harvest') { dirty = true; return; }
    dirty = false; drawnFor = dayKey(); drawnSync = syncKey(); drawnGaps = gapsNow().rows;
    shutRow();
    const marked = model().personal, own = onYields() ? askYields() : null, ask = !own && onAsked(), pick = !own && onPicked(), looked = own ? null : onSold() ? root.LRFSoldPage : onBack() ? root.LRFLookBackPage : null, m = ask || pick || looked ? model('commercial') : shownModel(), host = $('hvWrap'), was = $('hvScroll'), keepTop = was ? was.scrollTop : 0, keepLeft = was ? was.scrollLeft : null, wk = thisWeek(m);
    const needle = query.trim().toLowerCase();
    const rows = m.rows.filter(r => r.total > 0 && (group === 'all' || r.group === group) && (!needle || r.name.toLowerCase().includes(needle) || UI.cropName(r.name).toLowerCase().includes(needle) || r.varieties.some(v => v.name.toLowerCase().includes(needle))));
    if (ask) readKitchens();
    const cols = columns(m), any = m.rows.some(r => r.total > 0), fig = figures(m, cols);
    const phone = onPhone(), nothing = (words, go, press) => h('section.np-fc-empty', { dataset: { hook: 'fc-empty' } }, h('p', words), P.key(go, press, { look: 'go' }));
    const none = () => nothing('Nothing in this plan has a harvest to forecast yet.', phone ? 'Open the full planner' : 'Open the Map', () => { if (phone) root.LRFSowView.leavePhone(); App.setView('map'); });
    // the page is also drawn with nothing pressed, once the days to sow by are worked out: the focus stays on the key it was on
    const on = host.contains(document.activeElement) ? document.activeElement : null, held = on?.id || '', line = on?.matches('.np-fc-crop') ? on.closest('tr') : null;
    host.toggleAttribute('data-phone', phone);
    UI.add(clear(host), own ? [phone ? [P.phoneHead('Forecast', { back: toMore, note: `${money(own.worth)} projected` }), sidesRow()] : drawHead(m, marked, wk), root.LRFYieldAsk.page(own)] : looked ? [phone ? backPhone(looked) : drawHead(m, marked, wk), looked.page(m, countedEntries(), phone, render)] : phone ? (pick ? pickedPhone() : any ? phonePage(model('commercial')) : [P.phoneHead('Forecast', { back: toMore }), none()]) : [drawHead(m, marked, wk),
      ask ? askedTable(m, cols) : pick ? pickedTable(m, cols) : !any ? none()
        : !rows.length ? nothing('No crop matches.', 'Show every crop', () => { query = ''; group = 'all'; render(); }) : table(m, cols, rows, fig)]);
    const back = held && ($(held) || (held.startsWith('hvCard') && $('hvScroll')));   // a card that is gone leaves the keyboard on the table beside it
    if (back) back.focus({ preventScroll: true });
    else if (line) [...host.querySelectorAll('tr[data-crop] .np-fc-crop')].find(b => b.closest('tr').dataset.crop === line.dataset.crop && b.closest('tr').dataset.thing === line.dataset.thing)?.focus({ preventScroll: true });
    const scroller = $('hvScroll'), at = ask ? 'asked' : pick ? 'picked' : fit ? 'season' : grain;
    if (scroller) {
      if (fit) {
        // where even "1.2k" will not go in its column, the column keeps its color and the figure is under the pointer
        const wide = td => { const r = document.createRange(); r.selectNodeContents(td); return r.getBoundingClientRect().width; };
        // on Picked every week has its figure, with one at each side of it: one that would touch the next is left out
        const over = [...scroller.querySelectorAll('tbody td.np-fc-c:not([data-zero]):not([data-same]):not([data-long])')].filter(td => (pick ? wide(td) > td.clientWidth - 2 : td.scrollWidth > td.clientWidth + 1));
        const foot = scroller.querySelector('tfoot tr'), narrow = !!foot && [...foot.querySelectorAll('td.np-fc-c')].some(td => wide(td) > td.clientWidth - 4);
        for (const td of over) td.dataset.over = '';
        if (foot) foot.toggleAttribute('data-bare', narrow);
      } else if (keepLeft != null && render.lastGrain === at) scroller.scrollLeft = keepLeft;
      else {   // the week in hand, three columns in (or as near as the table scrolls), with a whole column against the crop names: never half of one
        const now = scroller.querySelector('thead th[data-now]');
        if (now) { const room = scroller.scrollWidth - scroller.clientWidth; let first = now; for (let i = 0; i < 3 && first.previousElementSibling && first.previousElementSibling.dataset.col; i++) first = first.previousElementSibling; const edge = scroller.querySelector('thead .np-fc-total').getBoundingClientRect().right, past = th => scroller.scrollLeft + th.getBoundingClientRect().left - edge; while (past(first) > room && first.previousElementSibling.dataset.col) first = first.previousElementSibling; scroller.scrollLeft = Math.max(0, past(first)); }
      }
      if (render.lastGrain === at) scroller.scrollTop = keepTop;
      scroller.addEventListener('scroll', () => shutRow(), { passive: true });
    }
    render.lastGrain = at;
  }
  function init() {
    // The table is some thousands of cells. It is drawn again when the plan changes, and otherwise only when what it would show
    // has changed: coming back to the page with nothing changed draws nothing, and a step of the date draws only when it moves
    // the column marked as now or the columns' ends (dayKey), or when the open beds for the weeks of none were found while Today was open. While another page shows, a change is only noted (dirty).
    const titled = () => { const el = $('hvTitle'); if (el) el.textContent = titleOf(App.state.date); };
    App.on('plan', render);
    App.on('phone', render);
    App.on('view', () => { shutRow(); if (App.state.view !== 'harvest') { if (menu) setMenu(''); return; } if (dirty || drawnFor !== dayKey() || drawnSync !== syncKey() || drawnGaps !== gapsNow().rows) render(); else titled(); });
    App.on('date', () => { if (App.state.view !== 'harvest') dirty = true; else if (dirty || drawnFor !== dayKey()) render(); else titled(); });
    const onSyncChange = () => {
      if (!App.state.ready) { dirty = true; return; }
      if (syncKey() === drawnSync) return;
      if (App.state.view !== 'harvest') { dirty = true; return; }
      const box = $('hvSearch');
      if (box && box === document.activeElement) redrawTyping(box); else render();
    };
    App.on('sync', onSyncChange);
    App.on('window', onSyncChange);
    document.addEventListener('pointerdown', e => {
      if (menu && !e.target.closest('.np-fc-menu')) setMenu('');
      if (rowMenu && !rowMenu.box.contains(e.target) && !rowMenu.key.contains(e.target)) shutRow();
    }, true);
    $('hvWrap').addEventListener('keydown', e => {
      if (e.key !== 'Escape' || (!menu && !rowMenu)) return;
      e.preventDefault(); e.stopPropagation();
      if (rowMenu) { shutRow(true); return; }
      const key = $('hvWrap').querySelector(`.np-fc-menu[data-menu="${menu}"] > .np-key`);
      setMenu('');
      key.focus();
    });
    // the whole season is fitted to the window as it is: a window made wider or narrower fits it again
    let soon = 0;
    root.addEventListener('resize', () => { shutRow(); if (App.state.view !== 'harvest') { dirty = true; return; } clearTimeout(soon); soon = setTimeout(render, 150); });
  }
  root.LRFHarvestView = { init, render, askYields() { turned = false; if (App.state.view !== 'harvest') { dirty = true; root.LRFSowView.openPage('harvest'); } else render(); }, model, pricesOf, openBuyerDemand, shareCrops: ids => share(null, ids), chefShown, plannable, showPeriod, get dirty() { return dirty; }, series: () => series, use: () => (model().personal ? use : 'all'), setUse(value) { if (USES.some(u => u[0] === value)) { use = value; render(); } },
    tight, measure: () => measure, setMeasure(value) { if (value === 'amounts' || value === 'dollars') { measure = value; render(); } }, fitted: () => fit, setFit(on) { fit = !!on; if (fit) grain = 'week'; render(); } };
})(window);
