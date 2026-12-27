/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the seed library.
 *
 * Varieties and crops are added and edited here. A variety can be read from a supplier's product
 * page: by its link, through the grower's own fetch service, or from the page pasted in, which
 * needs no service and no connection. Nothing is saved until it has been looked over.
 * "Seeds required" adds up what the plan needs of each variety. There are no order reminders.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, Lib = root.LRFLibrary, SL = root.LRFSeedLib, Reader = root.LRFReader, T = root.LRFThumbs, P = root.LRFParts;
  const { h, clear, add, num, toast, day } = UI;
  const $ = UI.$;
  // what the page is showing. sort 'crop' groups the list; down turns the sort round; kind is one kind of crop; shut: the grower closed the card
  const ui = { tab: 'list', query: '', filter: 'all', sort: 'first', down: false, kind: '', closed: new Set(), sel: null, shut: false, restore: null, menu: '', orders: false, rev: 0, panelKey: '', dirty: true };
  const ENV_LABEL = { field: 'Field', tunnel: 'Unheated tunnel', heated: 'Heated greenhouse', tower: 'Towers' };
  const BASIS_TEXT = { seed: 'seeding', direct: 'direct seeding', transplant: 'transplanting', unspecified: 'not stated' };
  const BASIS_OPTIONS = [['unspecified', 'As the crop'], ['seed', 'Seeding, in the nursery'], ['direct', 'Direct seeding, in place'], ['transplant', 'Transplanting into the bed']];
  const STAGE_OPTIONS = [['unspecified', 'Not stated'], ['mature', 'Mature'], ['baby', 'Baby'], ['flower', 'First flower or cut']];
  const NEW_CROP = '__new_crop__', NEW_VARIETY = '__new__';

  // ───────────────────────── link reader settings (this browser only) ─────────────────────────
  const SERVICE_KEY = 'lrf-next:fetch';
  function ownService() { try { const s = JSON.parse(root.localStorage.getItem(SERVICE_KEY) || 'null'); return s && typeof s === 'object' ? { base: String(s.base || ''), key: String(s.key || '') } : { base: '', key: '' }; } catch (_) { return { base: '', key: '' }; } }
  // A link is read through a fetch service of the grower's own where one is set in this browser; otherwise through Cloud sync, which
  // reads supplier pages from its version 2 on, for a device that is signed in. `how` says which: 'own', 'cloud', 'cloud-old' (signed
  // in, but the service is still the older code) or 'none'.
  const cloudService = () => (App.linkService ? App.linkService() : null);
  function linkHow() { const own = ownService(); if (Reader.serviceBase(own.base) && own.key.trim()) return 'own'; const c = cloudService(); return !c ? 'none' : c.v >= 2 ? 'cloud' : 'cloud-old'; }
  function service() { const how = linkHow(), c = cloudService(); return how === 'cloud' ? { base: c.base, key: c.key } : ownService(); }
  function keepService(s) { try { if (s) root.localStorage.setItem(SERVICE_KEY, JSON.stringify(s)); else root.localStorage.removeItem(SERVICE_KEY); return true; } catch (_) { return false; } }
  const serviceReady = () => { const how = linkHow(); return how === 'own' || how === 'cloud'; };

  // ───────────────────────── small form pieces ─────────────────────────
  const fld = (label, control, hint) => h('label.fld', h('span', label), control, hint ? h('small', hint) : null);
  const inp = (name, value, attrs = {}) => h('input', { name, value: value == null ? '' : value, autocomplete: 'off', ...attrs });
  const numIn = (name, value, attrs = {}) => inp(name, value, { type: 'number', step: 'any', min: 0, ...attrs });
  const sel = (name, options, value, attrs = {}) => h('select', { name, ...attrs }, options.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
  const val = (form, name) => { const el = form.elements[name]; return el ? el.value : undefined; };
  function openDialog(title, lead) {
    const body = h('div.dlg-body'), status = h('p.dlg-status', { role: 'status', 'aria-live': 'polite' });
    const el = h('dialog.dialog.wide', { oncancel: e => { e.preventDefault(); api.close(); } }, h('h2', title), lead ? h('p.dlg-lead', lead) : null, body, status);
    const api = { el, body, closed: false, close() { if (api.closed) return; api.closed = true; el.close(); el.remove(); }, say(text, kind) { status.textContent = text || ''; status.dataset.kind = kind || ''; } };
    document.body.append(el); el.showModal();
    return api;
  }
  const actions = (...buttons) => h('div.dialog-actions', buttons);
  const button = (label, onclick, kind) => h('button.btn' + (kind ? '.' + kind : ''), { type: 'button', onclick }, label);
  const cropName = c => (c ? c.name : 'Crop');
  const usedBy = id => App.state.plan.plantings.filter(p => p.varietyId === id).length;
  const sortedCrops = () => App.state.engine.crops().slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const daysText = v => v.catalogDtm ? (v.catalogDtmMax && v.catalogDtmMax !== v.catalogDtm ? `${v.catalogDtm}–${v.catalogDtmMax}` : String(v.catalogDtm)) : v.dtm > 0 ? String(v.dtm) : '';

  /** What the planner would count for a variety record, in each growing condition the farm has. */
  function planningDays(variety) {
    const plan = App.state.plan, others = plan.varieties.filter(v => v.id !== variety.id);
    const eng = E.create({ ...plan, varieties: [...others, variety] }, Lib), out = [];
    for (const env of eng.ENVS.filter(x => x !== 'tower' || App.shows().towers)) { const t = eng.timingFor(variety.cropId, variety.id, env); if (t.source !== 'none' && t.bed) out.push({ env, days: t.bed, source: t.source, printed: t.printed, basis: t.basis, off: t.off, by: t.startBy }); }
    return out;
  }
  function planningLine(variety, crop) {
    if (!crop) return 'Choose the crop to see the days the planner will count.';
    let list;
    try { list = planningDays(variety); } catch (_) { return ''; }
    if (!list.length) return '';
    const same = list.every(x => x.days === list[0].days), text = same ? `${list[0].days} days` : list.map(x => `${ENV_LABEL[x.env].toLowerCase()} ${x.days}`).join(' · ') + ' days';
    const supplier = list.some(x => x.source === 'supplier'), field = list.find(x => x.env === 'field') || list[0];
    let why = '';
    if (!variety.catalogDtm && !(variety.dtm > 0)) why = ' That is the crop’s number: this variety has none of its own.';
    else if (variety.catalogDtm && !supplier) why = ` The supplier’s ${variety.catalogDtm} days cannot be used as given (${crop.method === 'DS' && variety.catalogMaturityBasis === 'transplant' ? 'it counts from transplanting and this crop is direct sown' : 'less the nursery time it leaves nothing'}), so the crop’s number stands.`;
    else if (supplier && field.printed && field.days !== field.printed) why = ` The supplier prints ${field.printed} from ${BASIS_TEXT[field.basis] || 'seeding'}; ${field.basis === 'direct' ? `as a transplant it is in the bed ${field.off} days less` : 'the nursery time is taken off'}.${field.by === 'crop' ? ' That is the crop’s “Days counted from”, set on Crops.' : field.by === 'guess' ? ' That is a guess from the wording of the page: set it here or on the crop.' : ''}`;
    else if (supplier && (variety.catalogMaturityBasis || 'unspecified') === 'unspecified' && crop.method === 'TP') why = field.by === 'crop' ? ' The crop’s own is used: counted from transplanting.' : field.basis && field.basis !== 'unspecified' ? ` Nothing says where the days are counted from, so the planner goes by the page text and reads it as from ${BASIS_TEXT[field.basis]}.` : ' Nothing here or on the crop says where the days are counted from, so the printed days are counted from the day it goes in the bed.';
    return `The planner will count ${text} from the day it goes in the bed.${why}`;
  }

  // ───────────────────────── importer: a link, review, save; the page's text only once a link has failed ─────────────────────────
  /**
   * Why a link was not read, in plain words: which step failed and what to do about it.
   * { step: 'address' | 'setup' | 'signin' | 'connection' | 'list' | 'supplier' | 'page', text, fallback }.
   * `fallback` says whether a read was tried and failed, which is when copying the page's text is offered; a box left empty or an address that is not one is no failed read.
   */
  function linkFailure(error, address, how = linkHow()) {
    const below = ' Or copy the page’s text instead, below.', only = ' Copy the page’s text instead, below.';
    const msg = error && error.name !== 'TypeError' && error.message ? String(error.message) : '', own = how === 'own';
    let host = ''; try { host = new URL(address).hostname.replace(/^www\./, ''); } catch (_) { host = ''; }
    if (!String(address || '').trim()) return { step: 'address', fallback: false, text: 'Paste the product page’s address first.' };
    if (how === 'none') return { step: 'setup', fallback: true, text: 'Links are read through Cloud sync, and this device is not connected to it. Connect it under Devices and sync, on the farm’s page.' + below };
    if (how === 'cloud-old') return { step: 'setup', fallback: true, text: 'Your Cloud sync cannot read links until its newer code is pasted into Cloudflare (one paste, in the Worker lrf-plan-sync).' + below };
    if (/complete HTTPS product URL|public HTTPS supplier product page|does not resolve to a public/i.test(msg)) return { step: 'address', fallback: false, text: 'That is not a complete web address. It starts with https:// and is the page for one variety.' };
    if (/is not one of the supplier sites/i.test(msg)) return { step: 'list', fallback: true, text: `${host || 'That site'} is not on the list of suppliers whose pages can be read from a link.` + only };
    if (root.navigator && root.navigator.onLine === false) return { step: 'connection', fallback: true, text: 'This device is not online, so the link was not read. Try again once it is.' + below };
    if (/fetch service did not answer/i.test(msg)) return { step: 'connection', fallback: true, text: (own ? 'Your fetch service did not answer. Check its address, at the foot of this window, and that this device is online.' : 'Cloud sync did not answer, so the link was not read. Check that this device is online, and try again.') + below };
    if (/refused the key/i.test(msg)) return { step: 'signin', fallback: true, text: (own ? 'Your fetch service refused its key. Check the key, at the foot of this window.' : 'Cloud sync did not accept this device, so the link was not read. Press the farm’s name, then Devices and sync, and connect again.') + below };
    if (/no key set|Set the fetch service/i.test(msg)) return { step: 'setup', fallback: true, text: (own ? 'Your fetch service is not fully set up: it needs its address and its key, at the foot of this window.' : 'Cloud sync is not ready to read links on this device. Press the farm’s name, then Devices and sync, and connect again.') + below };
    if (/blocked the reader|verification page/i.test(msg)) return { step: 'supplier', fallback: true, text: `${host || 'The supplier'} refused to give its page to the reader.` + only };
    if (/took too long/i.test(msg)) return { step: 'supplier', fallback: true, text: `${host || 'The supplier’s site'} took too long to answer. Try again.` + below };
    if (/could not be reached|could not be verified|could not be resolved|empty response/i.test(msg)) return { step: 'supplier', fallback: true, text: `${host || 'The supplier’s site'} could not be reached. Try again.` + below };
    if (/\(HTTP 404\)/.test(msg)) return { step: 'supplier', fallback: true, text: `${host || 'The supplier'} has no page at that address. Check the link.` + below };
    if (/\(HTTP \d+\)/.test(msg)) return { step: 'supplier', fallback: true, text: `${host || 'The supplier'} did not give the page ${(/\(HTTP \d+\)/.exec(msg) || [''])[0]}. Try again.` + below };
    // the page came, and is not one variety's page: the reader's own sentence says what it found
    if (/several products|an article|could not be identified|redirects too many|Berbee/i.test(msg)) return { step: 'page', fallback: true, text: msg.replace(' or product text.', '.').replace(', or copy the displayed product details.', '.') + below };
    return { step: 'page', fallback: true, text: (msg ? msg.split(/(?<=\.)\s/)[0] : 'The page could not be read.') + only };
  }
  function openImporter(startURL, startCropId) {
    const d = openDialog('Add a variety from a link', 'Nothing is saved until you have looked it over.');
    let busy = false;
    const how = linkHow();
    const url = inp('url', startURL || '', { type: 'text', inputMode: 'url', placeholder: 'https://… the page for one variety', spellcheck: false });
    const pasteName = inp('pasteName', '', { maxLength: 200 });
    const pasteText = h('textarea', { name: 'pasteText', rows: 6, maxLength: 96000, placeholder: 'Ctrl+V' });
    const readBtn = button('Read page', () => read('link'), 'primary'), pasteBtn = button('Read pasted page', () => read('paste'));
    const suppliers = 'Johnny’s, Berbee, Harris, Fedco and 11 other suppliers are on its list.';
    const hint = how === 'cloud' ? 'Paste the product page’s address. It is read through your Cloud sync: ' + suppliers : how === 'own' ? 'Paste the product page’s address. It is read through your fetch service: ' + suppliers
      : how === 'cloud-old' ? 'Your Cloud sync can read links once its newer code is pasted into Cloudflare (one paste, in the Worker lrf-plan-sync).' : 'Links are read through Cloud sync once this device is connected (Devices and sync, on the farm’s page).';
    // said where the link failed, above what to do instead; both stay out of sight until a link has failed
    const failed = h('p.sd-fail', { id: 'sdFail', role: 'alert', hidden: true });
    const fallback = h('section.sd-fallback', { id: 'sdFallback', hidden: true, 'aria-label': 'Copy the page’s text instead' },
      h('h3', 'Copy the page’s text instead'),
      h('ol.sd-steps',
        h('li', 'On the product page, press ', h('kbd', 'Ctrl'), '+', h('kbd', 'A'), ' then ', h('kbd', 'Ctrl'), '+', h('kbd', 'C'), ' (', h('kbd', '⌘'), ' on a Mac).'),
        h('li', h('label', { for: 'sdPasteText' }, 'Paste it here.'), pasteText),
        h('li', h('label', { for: 'sdPasteName' }, 'Type the variety’s name, as the supplier gives it.'), pasteName)),
      h('div.sd-row', pasteBtn, h('span.dlg-hint', 'The link above is kept as the variety’s source.')),
      h('p.dlg-hint.sd-linkhow', { id: 'sdLinkHow', dataset: { how } }, h('button.btn.quiet.small', { type: 'button', id: 'sdSettings', dataset: { hook: 'seeds-fetch-own' }, onclick: () => openSettings() }, how === 'own' ? 'A fetch service of your own is set in this browser…' : 'Use a fetch service of your own instead…')));
    pasteText.id = 'sdPasteText'; pasteName.id = 'sdPasteName';
    const intake = h('form.sd-intake', { dataset: { how }, onsubmit: e => { e.preventDefault(); read('link'); } },
      fld('Product link', url, hint), h('div.sd-row', readBtn, button('Cancel', () => d.close())), failed, fallback);
    d.body.append(intake);
    url.focus();
    const done = () => { busy = false; readBtn.disabled = pasteBtn.disabled = false; };
    const fail = f => {
      d.say(''); failed.textContent = f.text; failed.dataset.step = f.step; failed.hidden = false;
      if (f.fallback && fallback.hidden) { fallback.hidden = false; pasteText.focus({ preventScroll: true }); fallback.scrollIntoView({ block: 'nearest' }); }
      done();
    };

    async function read(from) {
      if (busy) return;
      let data;
      const address = url.value.trim(), now = linkHow();
      if (from === 'link' && (!address || now === 'none' || now === 'cloud-old')) { fail(linkFailure(null, address, now)); return; }
      // copied text does not say which of its lines is the name; page source carries its own
      const name = pasteName.value.trim(), source = /<(?:html|body|main|script)\b/i.test(pasteText.value);
      if (from === 'paste' && !pasteText.value.trim()) { d.say('Paste the page’s text into the box first.', 'bad'); pasteText.focus(); return; }
      if (from === 'paste' && !name && !source) { d.say('Type the variety’s name too: copied text does not say which of its lines is the name.', 'bad'); pasteName.focus(); return; }
      busy = true; readBtn.disabled = pasteBtn.disabled = true; failed.hidden = true; d.say(from === 'link' ? 'Reading the page…' : 'Reading what you pasted…');
      try {
        if (from === 'link') data = await Reader.readLink(address, service());
        else data = Reader.readPasted(pasteText.value, address, name || 'Variety');
      } catch (error) {
        if (d.closed) return;
        if (from === 'link') fail(linkFailure(error, address, now));
        else { d.say(error && error.name !== 'TypeError' && error.message ? error.message : 'What was pasted could not be read as a product page.', 'bad'); done(); }
        return;
      }
      busy = false;
      if (d.closed) return;
      d.say('');
      review(d, data, startCropId, () => { clear(d.body).append(intake); readBtn.disabled = pasteBtn.disabled = false; d.say(''); });
    }
  }

  function review(d, data, startCropId, back) {
    const eng = App.state.engine, plan = App.state.plan, crops = sortedCrops(), f = data.facts || {}, ev = data.evidence || {};
    const guess = SL.inferCrop(data, crops) || startCropId || '';
    const exact = x => (x && x.min === x.max ? x.min : '');
    const nursery = f.nurseryDays || null;
    const form = h('form.sd-review', { novalidate: true, onsubmit: e => { e.preventDefault(); save(); } });
    const cropSel = sel('cropId', [['', 'Choose the crop'], ...crops.map(c => [c.id, c.name]), [NEW_CROP, '+ A new crop…']], guess, { required: true });
    const newCropBox = h('div.sd-grid.sd-newcrop', { hidden: true },
      fld('New crop name', inp('newCropName', '', { maxLength: 160 })), fld('Plant family (optional)', inp('newCropFamily', '', { maxLength: 160 })),
      fld('How it is planted', sel('newCropMethod', [['TP', 'Transplanted'], ['DS', 'Direct sown']], 'TP')), fld('Planted from', sel('newCropMaterial', [['seed', 'Seed'], ['plant', 'Bought-in plants'], ['bulb', 'Bulbs'], ['clove', 'Cloves'], ['piece', 'Seed pieces']], 'seed')));
    const matchBox = h('div.sd-match'), planLine = h('p.sd-plan'), startNote = h('p.sd-evidence');
    const basisSel = sel('basis', BASIS_OPTIONS, SL.startOf(f.maturityBasis, ev.maturityBasis && ev.maturityBasis.value));
    const stageSel = sel('stage', STAGE_OPTIONS, 'unspecified');
    const dtmMin = numIn('dtmMin', f.maturity ? f.maturity.min : '', { min: 1, max: 3650, step: 1 }), dtmMax = numIn('dtmMax', f.maturity ? f.maturity.max : '', { min: 1, max: 3650, step: 1 });
    const printed = ev.maturity && ev.maturity.value ? String(ev.maturity.value).slice(0, 120) : '';
    const stageButtons = (data.stages || []).map(s => button(`${s.min === s.max ? s.min : s.min + '–' + s.max} · ${s.stage}`, () => {
      dtmMin.value = s.min; dtmMax.value = s.max;
      stageSel.value = /baby|leaf/.test(s.stage) ? 'baby' : /flower|bloom|cut/.test(s.stage) ? 'flower' : /full|ripe|mature|red|orange|yellow|seed/.test(s.stage) ? 'mature' : stageSel.value;
      refresh();
    }, 'small'));
    const start = data.start || { basis: 'unspecified', statement: '' };
    add(startNote, start.statement ? h('span', `${start.source || 'Supplier page'}: “${start.statement}”`) : h('span', 'The page does not say what its days are counted from.'),
      start.conditional ? h('b', ' It gives a rule per use, so choose.') : null);
    const photo = data.images && data.images[0] ? h('img.sd-photo', { src: data.images[0].url, alt: '', referrerPolicy: 'no-referrer', loading: 'lazy', onerror: e => { const note = e.target.nextElementSibling; if (note && note.classList.contains('sd-photo-note')) note.remove(); e.target.remove(); } }) : null;

    form.append(
      h('div.sd-cols',
        h('div',
          h('h3', 'Variety and source'),
          h('div.sd-grid', fld('Variety name', inp('name', data.name, { maxLength: 200, required: true })), fld('Crop', cropSel), fld('Supplier', inp('supplier', data.supplier)), fld('Product code', inp('sku', data.sku))),
          newCropBox, matchBox,
          h('h3', 'Days to maturity'),
          printed ? h('p.sd-evidence', h('span', `The page prints: “${printed}”`), stageButtons.length ? h('span.sd-stages', stageButtons) : null) : h('p.sd-evidence', 'No days to maturity were found on the page.'),
          h('div.sd-grid', fld('Earliest day', dtmMin), fld('Latest day', dtmMax), fld('Days counted from', basisSel), fld('Harvest stage', stageSel)),
          startNote, planLine,
          h('h3', 'Growing and seed'),
          h('div.sd-grid',
            fld('In-row spacing (in)', numIn('inRow', exact(f.inRow)), f.inRow && f.inRow.min !== f.inRow.max ? `Page: ${f.inRow.printed}` : ev.inRow && ev.inRow.label === 'Alternative spacing instructions' ? `Page gives ${ev.inRow.value}` : 'Empty uses the crop’s'),
            fld('Rows per bed', numIn('rowsPerBed', '', { min: 1, max: 1000, step: 1 }), 'Empty uses the crop’s'),
            fld('Days in nursery', numIn('nurseryDays', exact(nursery), { max: 728 }), nursery ? `Page: ${nursery.min === nursery.max ? nursery.min : nursery.min + '–' + nursery.max} days` : 'Empty uses the crop’s'),
            fld('Germination (%)', numIn('germ', f.germinationPercent, { max: 100 }), 'Empty uses the plan’s'),
            fld('Seeds per packet', numIn('seedsPerPacket', f.seedsPerPacket, { min: 1 })), fld('Seeds per ounce', numIn('seedsPerOz', f.seedsPerOz, { min: 1 }), f.seedsPerLb ? `Page: ${num(f.seedsPerLb)} per lb` : null))),
        h('aside.sd-side', photo, photo ? h('p.dlg-hint.sd-photo-note', 'Kept with the variety when it is saved.') : null,
          (data.warnings || []).length ? h('ul.sd-warn', data.warnings.map(w => h('li', w))) : null,
          h('p.dlg-hint', `${data.extraction || 'Read'}${(data.refined || []).length ? ' · corrected here: ' + data.refined.map(k => (k === 'maturity' ? 'days' : 'where the days are counted from')).join(', ') : ''}`))),
      h('details.sd-all', h('summary', `Everything read from the page (${(data.specifications || []).length} details, ${(data.prices || []).length} prices)`),
        h('dl', (data.specifications || []).slice(0, 150).map(p => [h('dt', p.label), h('dd', String(p.value).slice(0, 400))])),
        (data.prices || []).length ? h('p.dlg-hint', data.prices.map(p => `${p.label}: ${p.currency || ''} ${p.price}`).join(' · ')) : null,
        h('pre.sd-source', data.sourceText || '')),
      actions(button('Back', back), button('Cancel', () => d.close()), h('button.btn.primary', { type: 'submit', id: 'sdSave' }, 'Save to the library')));
    clear(d.body).append(form);

    const input = () => {
      const o = {};
      for (const name of ['name', 'cropId', 'supplier', 'sku', 'dtmMin', 'dtmMax', 'basis', 'stage', 'inRow', 'rowsPerBed', 'nurseryDays', 'germ', 'seedsPerPacket', 'seedsPerOz']) o[name] = val(form, name) || '';
      o.existingId = val(form, 'existingId') || '';
      o.newCrop = { name: val(form, 'newCropName'), family: val(form, 'newCropFamily'), method: val(form, 'newCropMethod'), material: val(form, 'newCropMaterial') };
      return o;
    };
    function candidate(o, crop) {
      const result = SL.fields(data, o), saved = o.existingId && o.existingId !== NEW_VARIETY ? eng.variety(o.existingId) : null;
      const base = saved ? { ...saved } : { id: 'v_url_' + App.uid(), cropId: result.patch.cropId };
      return { saved, after: { ...SL.apply(base, result), ...SL.derived(E, data.sourceText, result.patch.catalogDtmText) } };
    }
    function refresh() {
      const o = input(), fresh = o.cropId === NEW_CROP, crop = fresh ? { id: NEW_CROP, method: o.newCrop.method } : eng.crop(o.cropId);
      newCropBox.hidden = !fresh;
      // a saved variety this page belongs to
      const list = crop && !fresh ? SL.matches(plan, data, crop.id) : [], other = crop && !fresh ? SL.elsewhere(plan, data, crop.id) : null, keep = o.existingId;
      clear(matchBox);
      if (other) matchBox.append(h('p.sd-evidence.bad', `This page is already saved as ${other.name} under ${cropName(eng.crop(other.cropId))}. Choose that crop, or remove that variety first.`));
      else if (list.length) matchBox.append(fld('Already in the library', sel('existingId', [...list.map(v => [v.id, `Update ${v.name}${usedBy(v.id) ? ` (${usedBy(v.id)} planting${usedBy(v.id) === 1 ? '' : 's'})` : ''}`]), [NEW_VARIETY, 'Save as another variety']], list.some(v => v.id === keep) || keep === NEW_VARIETY ? keep : list[0].id, { onchange: refresh }),
        'Updating keeps the variety’s plantings. Those without their own days follow the new figures.'));
      const updating = list.length && (val(form, 'existingId') || '') !== NEW_VARIETY;
      $('sdSave').textContent = updating ? 'Update the saved variety' : 'Save to the library';
      $('sdSave').disabled = !!other;
      let line = '';
      if (crop && !fresh) { try { line = planningLine(candidate(input(), crop).after, crop); } catch (error) { line = error.message; } }
      else if (fresh) line = 'A new crop starts at 60 days until you set them on Crops.';
      planLine.textContent = line;
    }
    form.addEventListener('input', refresh); form.addEventListener('change', refresh);
    refresh();

    async function save() {
      const o = input(), ops = [];
      try {
        let crop = eng.crop(o.cropId);
        if (o.cropId === NEW_CROP) {
          if (eng.crops().some(c => SL.norm(c.name) === SL.norm(o.newCrop.name))) throw new Error('A crop with that name already exists. Choose it from the list.');
          crop = SL.newCrop(o.newCrop, 'c_' + App.uid());
          ops.push({ kind: 'crop', before: null, after: crop }, cropListOp(crop.id));
          o.cropId = crop.id;
        }
        if (!crop) throw new Error('Choose the crop this variety belongs to.');
        if (o.dtmMin && crop.method === 'TP' && o.basis === 'unspecified' && !(await UI.confirm({ title: 'Save without saying where the days are counted from?', confirmLabel: 'Save anyway', body: `${crop.name} is transplanted, and the page’s ${o.dtmMin} days could be counted from seeding or from transplanting. Those differ by the whole nursery time. ${planLine.textContent}` }))) return;
        const { saved, after } = candidate(o, crop);
        // The page's first product picture is the variety's photo. One it already has is left alone.
        const picture = data.images && data.images[0] && data.images[0].url;
        if (picture && /^https:\/\//i.test(picture) && !(saved && saved.photo)) after.photo = { sourceUrl: picture, sourcePage: data.url || after.url || '', credit: after.supplier || after.source || '', importedAt: new Date().toISOString() };
        ops.push({ kind: 'variety', before: saved || null, after });
        const label = saved ? `Update ${after.name} from its supplier page` : `Add ${after.name} to the library`;
        if (!(await App.revise(label, ops))) return;
        const previous = saved ? await App.varietyRecord(saved.id) : null;
        const kept = await App.keepVarietyRecord(after.id, SL.record(data, o, previous));
        d.close();
        if (!kept) toast(`${after.name} is saved. This view has nowhere to keep the page text itself, so a copy made here will carry the variety without it.`);
        ui.query = ''; $('sdSearch').value = ''; ui.filter = 'all'; ui.closed.delete(after.cropId); ui.sel = { type: 'variety', id: after.id }; schedule();
        if (!T.get(after.id)) App.rebuildThumbs([after.id]);   // fetched and kept when it can be; shown from the supplier's site until then
      } catch (error) { d.say(error.message || 'That could not be saved.', 'bad'); }
    }
  }
  /** Adding a crop also puts it on the grower's own crop list. */
  function cropListOp(cropId) {
    const settings = App.state.plan.settings || {}, list = settings.cropTypeList && settings.cropTypeList.v === 1 ? settings.cropTypeList : { v: 1, added: [], removed: [], deleted: [] };
    return { kind: 'settings', before: settings, after: { ...settings, cropTypeList: { ...list, added: [...new Set([...(list.added || []), cropId])], removed: (list.removed || []).filter(id => id !== cropId) } } };
  }

  // ───────────────────────── a variety, by hand ─────────────────────────
  function openVariety(variety, startCropId, inPanel) {
    const eng = App.state.engine, crops = sortedCrops(), v = variety || { cropId: startCropId || '' }, n = variety ? usedBy(variety.id) : 0;
    const d = inPanel || openDialog(variety ? variety.name : 'Add a variety by hand', variety ? `${cropName(eng.crop(v.cropId))}${n ? ` · in ${n} planting${n === 1 ? '' : 's'}` : ' · not planted this season'}` : 'For a variety with no supplier page. One with a page is better added from it.');
    const hasSupplierDays = !!v.catalogDtm, evidence = h('p.sd-evidence'), planLine = h('p.sd-plan');
    const form = h('form.sd-review', { novalidate: true, onsubmit: e => { e.preventDefault(); save(); } },
      h('h3', 'Variety and source'),
      h('div.sd-grid', fld('Variety name', inp('name', v.name, { maxLength: 200, required: true })),
        fld('Crop', sel('cropId', [['', 'Choose the crop'], ...crops.map(c => [c.id, c.name])], v.cropId, { disabled: n > 0 }), n ? 'Fixed while plantings use it' : null),
        fld('Supplier', inp('supplier', v.supplier || (v.source === 'Farm entry' ? '' : v.source))), fld('Product code', inp('sku', v.sku)),
        h('label.fld.span2', h('span', 'Product page'), inp('url', v.url, { type: 'text', inputMode: 'url', spellcheck: false }))),
      h('h3', 'Days to maturity'),
      h('div.sd-grid', fld('Supplier’s earliest day', numIn('dtmMin', v.catalogDtm, { min: 1, max: 3650, step: 1 })), fld('Supplier’s latest day', numIn('dtmMax', v.catalogDtmMax, { min: 1, max: 3650, step: 1 })),
        fld('Days counted from', sel('basis', BASIS_OPTIONS, v.catalogMaturityBasis || 'unspecified')), fld('Harvest stage', sel('stage', STAGE_OPTIONS, v.catalogHarvestStage || 'unspecified')),
        hasSupplierDays ? null : fld('Your own days to harvest', numIn('dtm', v.dtm, { min: 1, max: 3650, step: 1 }), 'From the day it goes in the bed. Use this or the supplier’s days.')),
      evidence, planLine,
      h('h3', 'Growing and seed'),
      h('div.sd-grid',
        fld('In-row spacing (in)', numIn('inRow', v.inRow), 'Empty uses the crop’s'), fld('Row spacing (in)', numIn('rowSp', v.rowSp), 'Empty uses the crop’s'), fld('Rows per bed', numIn('rowsPerBed', v.rowsPerBed, { min: 1, max: 1000, step: 1 }), 'Empty uses the crop’s'),
        // its days from sowing to planting, its germination and its seeds a cell have one home: Crop data
        variety && v.cropId ? h('p.dlg-hint.span2', { dataset: { hook: 'seeds-variety-start' } }, 'Germination, days from sowing to planting and seeds a cell: ', h('button.link', { type: 'button', onclick: () => { d.close(); toStart(v.cropId); } }, 'on Crops'), '.') : null,
        fld('Seeds per packet', numIn('seedsPerPacket', v.seedsPerPacket, { min: 1 })), fld('Seeds per ounce', numIn('seedsPerOz', v.seedsPerOz, { min: 1 })), fld('Seeds per pound', numIn('seedsPerLb', v.seedsPerLb, { min: 1 })),
        h('label.fld.span2', h('span', 'Notes'), h('textarea', { name: 'notes', rows: 2, value: v.notes || '' }))),
      // on a variety's card the form is its Details opened for editing: Cancel and Save only, the rest is under the card's "⋯"
      inPanel && inPanel.card ? h('div.sc-acts', button('Cancel', () => d.close(), 'small'), h('button.btn.small.primary', { type: 'submit', dataset: { hook: 'seed-card-save' } }, 'Save')) : actions(
        variety && !n ? button('Remove from the library', remove, 'danger') : null,
        variety && v.url ? button('Read its page again', () => { d.close(); openImporter(v.url, v.cropId); }) : null,
        h('span.grow'), button(inPanel ? 'Revert' : 'Cancel', () => d.close()), h('button.btn.primary', { type: 'submit' }, variety ? 'Save' : 'Add to the library')));
    d.body.append(form);

    // what the supplier's page said, when its text was kept
    if (variety) App.varietyRecord(variety.id).then(record => {
      if (d.closed || !record) return;
      const w = record.webImport || {}, s = Reader.maturityStatement({ url: v.url, sourceText: record.catalogSourceText || w.sourceText || '', specifications: w.specifications || [] });
      const printed = w.evidence && w.evidence.maturity && w.evidence.maturity.value ? String(w.evidence.maturity.value).slice(0, 120) : '';
      const said = SL.startOf(s.basis, s.statement);
      add(clear(evidence), printed ? h('span', `The page printed: “${printed}”. `) : null, s.statement ? h('span', `${s.source}: “${s.statement}”`) : h('span', 'Its saved page does not say what the days are counted from.'),
        said !== 'unspecified' && said !== val(form, 'basis') ? button(`Set to ${BASIS_TEXT[said]}`, () => { form.elements.basis.value = said; refresh(); }, 'small') : null);
    }).catch(() => {});

    const input = () => {
      const o = {};
      for (const name of ['name', 'cropId', 'supplier', 'sku', 'url', 'dtmMin', 'dtmMax', 'basis', 'stage', 'inRow', 'rowSp', 'rowsPerBed', 'seedsPerPacket', 'seedsPerOz', 'seedsPerLb', 'notes']) o[name] = val(form, name) || '';
      if (!hasSupplierDays) o.dtm = val(form, 'dtm') || '';
      // germination and days in nursery are kept as they stand: they are typed on Crop data
      return o;
    };
    function build() {
      const o = input();
      if (o.url && !SL.urlKey(o.url)) throw new Error('Product page: give a complete https address, or leave it empty.');
      const result = SL.fields(null, o, { edit: !!variety, hadSupplierDays: hasSupplierDays });
      if (variety && o.nurseryDays === '') result.cleared.push('gh');
      const base = variety ? { ...variety } : { id: 'v_named_' + App.uid(), cropId: result.patch.cropId };
      const after = SL.apply(base, result);
      // an edit that leaves the days and their starting point alone does not change how they are read
      if (variety && !variety.catalogSourceChoice && after.catalogDtm === variety.catalogDtm && after.catalogMaturityBasis === (variety.catalogMaturityBasis || 'unspecified')) delete after.catalogSourceChoice;
      if (!after.catalogDtm && !variety) for (const key of ['catalogDtm', 'catalogDtmMax', 'catalogMaturityBasis', 'catalogDtmText', 'catalogHarvestStage', 'catalogSupplier', 'catalogTitle', 'catalogPage', 'catalogYear', 'catalogPdfPage', 'maturitySource']) delete after[key];
      return after;
    }
    function refresh() { try { const after = build(); planLine.textContent = planningLine(after, eng.crop(after.cropId)); } catch (error) { planLine.textContent = error.message; } }
    form.addEventListener('input', refresh); form.addEventListener('change', refresh);
    refresh();

    let saving = false;
    async function save() {
      if (saving || d.closed) return;
      saving = true;
      try { await saveOnce(); } finally { saving = false; }
    }
    async function saveOnce() {
      try {
        const after = build();
        if (!eng.crop(after.cropId)) throw new Error('Choose the crop this variety belongs to.');
        if (!variety && App.state.plan.varieties.some(x => x.active !== false && !x.deleted && x.cropId === after.cropId && SL.varietyKey(x.name) === SL.varietyKey(after.name))) throw new Error(`${after.name} is already in the library under ${cropName(eng.crop(after.cropId))}.`);
        // a placeholder variety stays one until something about it is really changed
        const flat = x => JSON.stringify(Object.keys(x).filter(k => k !== 'stub').sort().map(k => [k, x[k]]));
        if (variety && flat(after) === flat(variety)) { d.close(); return; }
        if (await App.revise(variety ? `Edit ${after.name}` : `Add ${after.name} to the library`, [{ kind: 'variety', before: variety || null, after }])) {
          if (!variety) {
            ui.sel = { type: 'variety', id: after.id };
            ui.closed.delete(after.cropId);
          }
          d.close();
          schedule();
          if (!T.get(after.id) || (variety && variety.name !== after.name)) App.rebuildThumbs([after.id]);
        }
      } catch (error) { d.say(error.message || 'That could not be saved.', 'bad'); }
    }
    async function remove() {
      if (await App.revise(`Remove ${variety.name} from the library`, [{ kind: 'variety', before: variety, after: { ...variety, active: false, deleted: true } }])) { d.close(); schedule(); }
    }
  }

  /** A crop on Crop data: the one home of how it is started, its spacing and its days. */
  const toStart = cropId => root.LRFCropView.open(cropId);

  // ───────────────────────── link reader settings ─────────────────────────
  function openSettings() {
    const now = ownService(), d = openDialog('A fetch service of your own', 'A web page may not read another website’s pages, so links are read through your own fetch service. Its address and key are kept in this browser only. They are never put in the plan or in a copy.');
    const base = inp('base', now.base, { type: 'text', inputMode: 'url', placeholder: 'https://… .workers.dev', spellcheck: false }), key = inp('key', now.key, { type: 'password', spellcheck: false, autocomplete: 'off' });
    const show = h('label.sd-check', h('input', { type: 'checkbox', onchange: e => { key.type = e.target.checked ? 'text' : 'password'; } }), ' Show the key');
    const typed = () => ({ base: base.value.trim(), key: key.value.trim() });
    let testing = false;
    const testBtn = button('Test connection', async () => {
      if (testing) return;
      testing = true; testBtn.disabled = true; d.say('Asking the service…');
      const result = await Reader.testService(typed());
      testing = false; testBtn.disabled = false;
      if (!d.closed) d.say(result.message, result.ok ? 'good' : 'bad');
    });
    d.body.append(h('form.sd-review', { onsubmit: e => { e.preventDefault(); } },
      fld('Service address', base), fld('Key', key), show,
      h('p.dlg-hint', 'The test sends the key to the service and asks it for one supplier’s home page. It reads nothing from your plan.'),
      actions(now.base || now.key ? button('Forget them', () => { keepService(null); d.close(); toast('The fetch service’s address and key were removed from this browser.'); schedule(); }, 'danger') : null, h('span.grow'), testBtn, button('Cancel', () => d.close()),
        button('Save', () => {
          const s = typed();
          if (s.base && !Reader.serviceBase(s.base)) { d.say('That is not a complete https address.', 'bad'); return; }
          if (!keepService(s.base || s.key ? s : null)) { d.say('This browser would not keep them. Its storage may be switched off.', 'bad'); return; }
          d.close(); toast(s.base && s.key ? 'Fetch service saved in this browser.' : 'Fetch service cleared.'); schedule();
          if (s.base && s.key) App.rebuildThumbs();   // variety photos that could not be fetched without it can be now
        }, 'primary'))));
  }

  // ───────────────────────── what the page reads (js/seedpage.js draws it, js/seedcard.js the variety opened) ─────────────────────────
  let frame = 0;
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(render); };
  const SUPPLIER_SHORT = [[/johnny/i, 'Johnny’s'], [/harris/i, 'Harris'], [/fedco/i, 'Fedco'], [/high\s*mowing/i, 'High Mowing'], [/berbee/i, 'Berbee'], [/stark/i, 'Stark Bro’s'], [/true\s*leaf/i, 'True Leaf'], [/territorial/i, 'Territorial'],
    [/paramount/i, 'Paramount'], [/osborne/i, 'Osborne'], [/whaley/i, 'A.P. Whaley'], [/trade\s*winds/i, 'Trade Winds'], [/pepper\s*joe/i, 'Pepper Joe’s'], [/rupp/i, 'Rupp'], [/sandia/i, 'Sandia']];
  const supplierShort = v => { const s = v.supplier || (v.source === 'Farm entry' ? '' : v.source) || ''; const hit = SUPPLIER_SHORT.find(([re]) => re.test(s)); return hit ? hit[1] : s; };
  // A variety whose printed days have no starting point of their own, in a crop that has none set either.
  const noStart = v => !!v.catalogDtm && (v.catalogMaturityBasis || 'unspecified') === 'unspecified' && !App.state.engine.startRule(v.cropId).set;
  const UNIT_PLACEHOLDER = { seeds: 'Seeds', g: 'Grams', plants: 'Plants', bulbs: 'Bulbs', cloves: 'Cloves', pieces: 'Seed pieces' };
  const qtyFormat = (value, unit) => num(value, unit === 'g' && Number(value) > 0 ? (Number(value) < 1 ? 2 : Number(value) < 10 ? 1 : 0) : 0);
  function unitText(unit, qty) {
    if (unit === 'g') return 'g';
    const one = Number(qty) === 1;
    if (unit === 'seeds') return one ? 'seed' : 'seeds';
    if (unit === 'plants') return one ? 'plant' : 'plants';
    if (unit === 'bulbs') return one ? 'bulb' : 'bulbs';
    if (unit === 'cloves') return one ? 'clove' : 'cloves';
    if (unit === 'pieces') return one ? 'seed piece' : 'seed pieces';
    return SL.UNIT_WORD[unit] || unit;
  }
  const stockDisplay = (value, unit) => `${qtyFormat(value, unit)} ${unitText(unit, value)}`;
  function hasLiveVarietyLots(inv) {
    const lots = inv && Array.isArray(inv.lots) ? inv.lots : [];
    for (const lot of lots) {
      if (!lot || typeof lot !== 'object' || lot.deleted === true) continue;
      if (!/^v:/.test(String(lot.key || '')) || !SL.STOCK_UNITS.includes(lot.unit)) continue;
      if (!(Number(lot.quantity) > 0)) continue;
      const life = SL.lifeOf(lot);
      if (life === 'ordered' || (life === 'usable' && lot.usable === true)) return true;
    }
    return false;
  }
  /** Lots that no row of the list counts, computed from required rows without vendor pack cover or shelf swaps. */
  function unlistedFor(eng, plan, live, need, stock, inv) {
    const byV = new Map();
    for (const r of need.rows) {
      if (!r.variety) continue;
      const stockKey = 'v:' + r.variety.id;
      const stockUnit = SL.stockUnit(r.unit);
      const list = byV.get(stockKey);
      if (!list) byV.set(stockKey, [stockUnit]);
      else if (r.unit === 'seeds' && list[0] !== 'seeds') byV.set(stockKey, [stockUnit, ...list]);
      else list.push(stockUnit);
    }
    for (const v of live) {
      const stockKey = 'v:' + v.id;
      if (byV.has(stockKey)) continue;
      const crop = eng.crop(v.cropId);
      const own = unitFor(crop);
      const stockUnit = SL.STOCK_UNITS.find(u => stock[stockKey + '|' + u]) || SL.stockUnit(own);
      byV.set(stockKey, [stockUnit]);
    }
    const needed = new Set(need.rows.map(r => (r.variety ? 'v:' + r.variety.id : 'c:' + (r.crop && r.crop.id)) + '|' + SL.stockUnit(r.unit)));
    return SL.unlisted(inv, plan, byV).filter(u => u.why !== 'unit' || !needed.has(u.lot.key + '|' + u.lot.unit));
  }
  let looseCache = null;

  /** Everything the page reads: each variety with what the plan needs of it and what is on hand. */
  function model() {
    const eng = App.state.engine, plan = App.state.plan, need = SL.required(eng, { today: App.today() }), stock = App.stockNow();
    const live = plan.varieties.filter(v => v.active !== false && !v.deleted), used = new Map(), usedCrop = new Map(), byV = new Map(), byCrop = new Map();
    for (const p of plan.plantings) { usedCrop.set(p.cropId, (usedCrop.get(p.cropId) || 0) + 1); if (p.varietyId) used.set(p.varietyId, (used.get(p.varietyId) || 0) + 1); }
    for (const r of need.rows) {
      r.stockKey = r.variety ? 'v:' + r.variety.id : 'c:' + (r.crop && r.crop.id); r.stockUnit = SL.stockUnit(r.unit);
      const s = stock[r.stockKey + '|' + r.stockUnit] || { onHand: 0, onOrder: 0 };
      r.onHand = s.onHand; r.onOrder = s.onOrder; r.short = Math.max(0, r.unit === 'g' ? Math.round((r.toSow - s.onHand - s.onOrder) * 10) / 10 : Math.ceil(r.toSow - s.onHand - s.onOrder));
      r.cover = r.variety && r.short > 0 ? App.coverFor(r.short, r.unit, r.variety) : null;   // what covers the shortfall, in the vendor's own sizes
      r.shelf = r.variety && r.short > 0 && root.LRFSwap ? root.LRFSwap.shelf(eng, r.variety.id, r, stock) : [];   // seed of the crop already on the shelf
      if (r.variety) {
        // a variety counted two ways (sown for one planting, bought in as plants for another) keeps its seed row first, the other under it
        const was = byV.get(r.variety.id);
        if (!was) byV.set(r.variety.id, r);
        else if (r.unit === 'seeds' && was.unit !== 'seeds') { r.alt = [...(was.alt || []), was]; delete was.alt; byV.set(r.variety.id, r); }
        else (was.alt || (was.alt = [])).push(r);
      }
      else if (r.crop) { if (!byCrop.has(r.crop.id)) byCrop.set(r.crop.id, []); byCrop.get(r.crop.id).push(r); }
    }
    // a variety that is not in this season's plan can still have seed on the shelf
    for (const v of live) {
      if (byV.has(v.id)) continue;
      const crop = eng.crop(v.cropId);
      const own = unitFor(crop);
      const stockUnit = SL.STOCK_UNITS.find(u => stock['v:' + v.id + '|' + u]) || SL.stockUnit(own);
      const unit = stockUnit === SL.stockUnit(own) ? own : stockUnit;
      const s = stock['v:' + v.id + '|' + stockUnit] || { onHand: 0, onOrder: 0 };
      byV.set(v.id, { key: 'v:' + v.id + '|' + unit, stockKey: 'v:' + v.id, stockUnit, variety: v, crop, unit, plantings: 0, waiting: 0, toSow: 0, total: 0, first: null, onHand: s.onHand, onOrder: s.onOrder, short: 0 });
    }
    // stock the list cannot count: a lot for a removed variety, or in a unit this variety's row does not use
    const unlisted = unlistedFor(eng, plan, live, need, stock, App.inventoryNow());
    for (const u of unlisted) if (u.why === 'unit') { const r = byV.get(u.variety.id); (r.odd || (r.odd = [])).push(u); }
    return { eng, plan, live, need, stock, used, usedCrop, byV, byCrop, unlisted, hasStock: Object.keys(stock).length > 0 };
  }
  // a live-tray crop sown in cells is counted in seeds; broadcast in an open tray, by weight
  /** A variety's own display unit for a new lot: plants where every planting of it is bought in, otherwise its crop's. */
  function unitOfVariety(v) {
    const eng = App.state.engine;
    const mine = App.state.plan.plantings.filter(p => p.varietyId === v.id && eng.calc(p));
    return mine.length && mine.every(p => eng.startedFrom(p) === 'plant') ? 'plants' : unitFor(eng.crop(v.cropId));
  }
  function unitFor(crop) {
    if (crop && crop.micro) return App.state.engine.liveSow(crop).how === 'cells' ? 'seeds' : 'g';
    const material = crop ? crop.plantingMaterial || (crop.material === 'bulb' ? 'bulb' : 'seed') : 'seed';
    return material === 'seed' ? 'seeds' : material + 's';
  }
  /** The unit a variety's lots are shown in (bulbs, cloves, seed pieces, plants, g or seeds); storage unit is SL.stockUnit of this. */
  function displayUnitOf(v) {
    const own = unitOfVariety(v);
    if (own === 'plants') return own;
    const stock = App.stockNow();
    const kept = SL.STOCK_UNITS.find(u => stock['v:' + v.id + '|' + u]);
    if (!kept) return own;
    return kept === SL.stockUnit(own) ? own : kept;
  }
  // ── stock ──
  async function receiveAll() {
    const lots = (App.inventoryNow().lots || []).filter(l => l && l.deleted !== true && SL.lifeOf(l) === 'ordered');
    if (!lots.length || !(await UI.confirm({ title: 'Mark every order as arrived?', confirmLabel: 'All arrived', body: `${lots.length} lot${lots.length === 1 ? '' : 's'} on order become seed on hand, each at the quantity ordered. One Undo puts them back. If part of the order has not come, mark those varieties one at a time instead.` }))) return;
    if (App.editStock(`${lots.length} orders arrived`, (lib, ctx) => { let next = lib; for (const lot of lots) next = SL.receiveLot(next, lot.id, ctx) || next; return next; })) toast(`${lots.length} orders are now on hand`, { label: 'Undo', run: App.undo });
  }
  /** Put a lot the list cannot count where it can: under the plan's unit, or under the live variety of the same name. */
  function refile(u, to, label) {
    if (App.editStock(label, (lib, ctx) => SL.moveLot(lib, u.lot.id, to, ctx), to.name || u.lot.name || '')) toast(label, { label: 'Undo', run: App.undo });
    else redraw();
  }
  const unitWord = unit => (unit === 'g' ? 'grams' : unit);
  /** A crop marked as bought-in plants that is in fact raised from seed: its rows then count seeds, and seed on the shelf counts. */
  function sowFromSeed(crop) {
    const own = (App.state.plan.crops || []).find(x => x.id === crop.id) || null;
    return App.revise(`${crop.name} is sown from seed`, [{ kind: 'crop', before: own, after: { ...(own || { id: crop.id }), plantingMaterial: 'seed' } }]);
  }
  const boughtIn = crop => !!crop && crop.plantingMaterial === 'plant';
  /** Does this variety's vendor list it in seed counts or weights? Canes and plugs come with neither. */
  const soldAsSeed = v => !!v && (App.packsFor(v).list.length > 0 || v.seedsPerPacket > 0 || v.seedsPerOz > 0 || v.seedsPerLb > 0);
  /**
   * A lot in one unit under a variety the plan counts in another: { said, ways: [{ fix, words, run }] }. Either the lot is misfiled (canes
   * ordered and recorded as seeds) or the crop is (seed on the shelf for a crop marked as bought-in plants). Only the grower knows which.
   */
  function unitChoice(u, name) {
    const lot = u.lot, crop = App.state.engine.crop(u.variety.cropId), n = qtyFormat(lot.quantity, lot.unit);
    // seed bought by weight for a crop counted in seeds (a live tray sown in cells, say), or the reverse: the vendor's seeds per gram turns one into the other
    const rate = SL.perGram(u.variety), q = Number(lot.quantity), turned = !(rate > 0) || !(q > 0) ? null : lot.unit === 'g' && u.unit === 'seeds' ? Math.floor(q * rate) : lot.unit === 'seeds' && u.unit === 'g' ? Math.round(q / rate * 10) / 10 : null;
    const rateText = rate > 0 ? `${num(rate, rate < 10 ? 1 : 0)} seeds a gram` : '', ways = [];
    if (turned != null) {
      const as = `${num(turned, u.unit === 'g' ? 1 : 0)} ${unitWord(u.unit)}`;
      ways.push({ fix: 'turn', words: `Count it as ${as}`, note: `${rateText}, from the variety’s record`, run: () => refile(u, { unit: u.unit, quantity: turned, reason: `${n} ${unitWord(lot.unit)} turned into ${unitWord(u.unit)} at ${rateText}, the figure on the variety.` }, `${name}: ${n} ${unitWord(lot.unit)} counted as ${as}`) });
    }
    ways.push({ fix: 'unit', words: `The packet is wrong: count ${n} ${unitWord(u.unit)}`, run: () => refile(u, { unit: u.unit, reason: `Counted in ${u.unit}, as the plan counts ${name}.` }, `${name}: ${n} counted as ${unitWord(u.unit)}`) });
    if (crop && lot.unit === 'seeds' && u.unit === 'plants' && boughtIn(crop) && soldAsSeed(u.variety)) ways.push({ fix: 'seed', words: `The crop is wrong: ${cropName(crop)} is sown from seed`, run: () => sowFromSeed(crop) });
    else if (crop) ways.push({ fix: 'crop', words: `The crop is wrong: open ${cropName(crop)}`, run: () => toStart(crop.id) });
    return { said: `Recorded as ${n} ${unitWord(lot.unit)}, but the plan counts ${name} in ${unitWord(u.unit)}, so nothing counts it.${turned != null ? '' : ' One of the two is wrong.'}`, ways };
  }
  function select(sel, keepFocus) {
    if (!sel && ui.sel && !keepFocus && $('sdPanel').contains(document.activeElement)) ui.restore = { ...ui.sel };
    else if (sel) ui.restore = null;
    ui.sel = sel;
    shutOrders();   // what is chosen is chosen on the list
    ui.shut = !sel;
    ui.keepFocus = !!keepFocus;
    schedule();
  }
  /** Draw the page again with the variety's card made afresh, although neither the plan nor the choice has changed. */
  const redraw = () => { ui.panelKey = ''; schedule(); };
  function knownVendors() {
    const seen = new Map(), live = App.state.plan.varieties.filter(v => v.active !== false && !v.deleted);
    for (const s of [...live.map(v => v.supplier || (v.source === 'Farm entry' ? '' : v.source) || ''), ...((App.inventoryNow().lots || []).map(l => (l && l.supplier) || ''))]) { const key = SL.supplierKey(s); if (key && !/\.[a-z]{2,}$/i.test(s.trim()) && !seen.has(key)) seen.set(key, s.trim()); }
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  }

  /**
   * What Loose ends in the header lists for this page (DESIGN.md, rule 4). Seed that no row can count needs the grower: until
   * it is put right the list asks for that seed again. Supplier days that do not say where they are counted from can wait.
   */
  function loose() {
    const eng = App.state.engine;
    const plan = App.state.plan;
    const inv = App.inventoryNow();
    const today = App.today();
    if (looseCache && looseCache.eng === eng && looseCache.inv === inv && looseCache.today === today && looseCache.rev === ui.rev) {
      return looseCache.rows;
    }
    const live = plan.varieties.filter(v => v.active !== false && !v.deleted);
    const open = live.filter(noStart).length;
    const unlisted = hasLiveVarietyLots(inv) ? unlistedFor(eng, plan, live, SL.required(eng, { today }), App.stockNow(), inv) : [];
    const rows = [
      unlisted.length ? { key: 'lots', kind: 'needs', name: 'Seed no line can count', detail: `${num(unlisted.length)} lot${unlisted.length === 1 ? '' : 's'}, asked for again until put right`, go: 'Show it', sign: 'packet', n: unlisted.length, open: () => { App.setView('seeds'); ui.tab = 'list'; select({ type: 'unlisted' }); } } : null,
      open ? { key: 'starts', kind: 'minute', name: 'Supplier days, counted from when?', n: open, open: () => { App.setView('seeds'); ui.filter = 'open'; ui.tab = 'list'; select(null); } } : null
    ].filter(Boolean);
    looseCache = { eng, inv, today, rev: ui.rev, rows };
    return rows;
  }
  function render() {
    if (!App.state.ready || App.state.view !== 'seeds') { ui.dirty = true; return; }
    ui.dirty = false;
    App.loadInventory().then(found => { if (found) redraw(); }).catch(() => {});
    root.LRFSeedPage.draw(model());
  }
  /**
   * What a variety's card reads and the steps it takes: the list's own rows for the variety, and the page's own steps (js/seedcard.js).
   * sel.type 'crop' is a crop planted with no variety chosen, whose seed is kept under the crop: its card has the packets and the days only.
   */
  function cardKit(m, sel) {
    const { eng } = m, v = sel.type === 'variety' ? eng.variety(sel.id) : null, crop = eng.crop(v ? v.cropId : sel.id), W = root.LRFSwap;
    const r = v ? m.byV.get(v.id) : null, rows = v ? [r, ...(r.alt || [])] : m.byCrop.get(sel.id) || [], n = v ? m.used.get(v.id) || 0 : rows.reduce((k, x) => k + x.plantings, 0);
    const name = v ? v.name : `${cropName(crop)}, no variety`, stockKey = v ? 'v:' + v.id : 'c:' + sel.id, said = v && W ? W.answer(v.id) : null;
    const change = (lot, patch, kind, label) => { if (!App.editStock(`${name}: ${label}`, (lib, ctx) => SL.updateLot(lib, lot.id, patch, kind, ctx), name)) redraw(); };
    const arrived = done => { if (done) toast(`${name}: the order is now on hand`, { label: 'Undo', run: App.undo }); else redraw(); };
    // what a packet can be entered in: the unit of each of its rows, once each. A variety with seed on the shelf in another unit keeps that one
    const shown = v && rows.length === 1 && !rows[0].plantings ? [displayUnitOf(v)] : rows.map(x => x.unit), units = shown.filter((u, i) => shown.findIndex(x => SL.stockUnit(x) === SL.stockUnit(u)) === i);
    return {
      m, v, crop, rows, n, name, stockKey, units: units.map(u => ({ unit: SL.stockUnit(u), shown: u, label: UNIT_PLACEHOLDER[u] || 'Seeds' })), supplier: v ? supplierShort(v) : '',
      redraw, select, planningDays, daysText, noStart, canChoose, fromOf, fromHelp, openOrder, refile, unitChoice, stockDisplay, toStart: () => toStart(crop.id), setStart: value => setStart(v, value),
      openImporter: () => openImporter(v.url, v.cropId),
      // every order of the variety's rows (seed, plugs) counted as on hand, in one step with one Undo
      receive: list => arrived(App.editStock(`${name}: order arrived`, (lib, ctx) => {
        let next = null;
        for (const row of list) for (const lot of SL.lotsFor(next || lib, row.stockKey)) if (lot.unit === row.stockUnit && lot.life === 'ordered') next = SL.receiveLot(next || lib, lot.id, ctx) || next;
        return next;
      }, name)),
      receiveLot: lot => arrived(App.editStock(`${name}: order arrived`, (lib, ctx) => SL.receiveLot(lib, lot.id, ctx), name)),
      change,
      moveLot: (lot, to) => (lot.life === 'ordered' && to === 'usable' ? arrived(App.editStock(`${name}: order arrived`, (lib, ctx) => SL.receiveLot(lib, lot.id, ctx), name)) : change(lot, { status: to }, 'availability', to === 'usable' ? 'on hand' : to === 'ordered' ? 'on order' : 'set aside')),
      dropLot: lot => { if (App.editStock(`${name}: delete a lot`, (lib, ctx) => SL.deleteLot(lib, lot.id, ctx), name)) toast(`${name}: a lot deleted`, { label: 'Undo', run: App.undo }); else redraw(); },
      savePacket: (unit, a) => savePacket({ v, name, stockKey }, unit, a),
      swapCan: !!W && !!v && n > 0 && W.choices(eng, v.id).length > 0,
      swapOpen: () => W.open(v.id, redraw),
      offers: r && r.shelf ? r.shelf.map(x => ({ ...x, open: () => W.open(v.id, redraw, x.id) })) : [],
      standIn: () => (W && v && n === 0 ? W.standsIn(eng, v.id, [...m.byV.values()], m.stock).map(x => ({ ...x, open: () => W.open(x.from.id, redraw, v.id) })) : []),
      swapSaid: said ? { text: said.text, undo: said.canUndo ? () => App.undo() : null } : null,
      pickPhoto: () => {
        const pick = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => {
          const file = e.target.files[0]; pick.remove();
          if (!file) return;
          try { const kept = await App.keepThumb(v.id, await T.make(file)); toast(kept === false ? 'Photo set for this session. This view has nowhere to keep it.' : `Photo set for ${v.name}.`); } catch (_) { toast('That file is not a picture this browser can read.'); }
        } });
        $('sdPanel').append(pick); pick.click();
      },
      remove: async () => { if (await App.revise(`Remove ${v.name} from the library`, [{ kind: 'variety', before: v, after: { ...v, active: false, deleted: true } }])) schedule(); },
      sowFromSeed: v && r.unit === 'plants' && boughtIn(crop) && soldAsSeed(v) ? () => sowFromSeed(crop) : null,
      bought: v ? boughtOf(v, crop) : null,
      editForm: close => {
        const body = h('div.np-sd-form', { dataset: { hook: 'seed-card-form' }, onkeydown: e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); box.close(); } } }), status = h('p.dlg-status', { role: 'status', 'aria-live': 'polite' });
        const box = { el: body, body, card: true, closed: false, close() { if (box.closed) return; box.closed = true; close(); }, say(text, kind) { status.textContent = text || ''; status.dataset.kind = kind || ''; } };
        openVariety(v, null, box);
        return [body, status];
      }
    };
  }
  /** Where a variety's printed days are counted from, set in the list or on its card. */
  async function setStart(v, value) {
    if (!(await App.revise(`${v.name}: days counted from ${BASIS_TEXT[value]}`, [{ kind: 'variety', before: v, after: { ...v, catalogMaturityBasis: value, catalogSourceChoice: v.catalogSourceChoice || 'url' } }]))) redraw();
  }
  /**
   * A packet entered on a card, in one step with one Undo. Seed is written as Count seed writes it (SL.countAdd, SL.countNone), so a packet
   * entered in either place is the same record; plants and bulbs are not in a seed count, and are a lot alone. a: { quantity, packSize, year }.
   * Returns '' once it is saved, or what stopped it.
   */
  function savePacket(t, u, a) {
    if (App.isSample()) return 'This is the sample plan. Load your own first.';
    const block = App.stockBlock();
    if (block) return block;
    const { v, name, stockKey } = t, what = a.quantity > 0 || a.packSize ? `${stockDisplay(a.quantity, u.shown)} on hand` : 'none, counted';
    const done = App.editStock(`${name}: ${what}`, (lib, ctx) => {
      if (u.shown !== 'seeds' && u.shown !== 'g') return SL.addLot(lib, { key: stockKey, unit: u.unit, quantity: a.quantity, status: 'usable', supplier: SL.supplierOf(v), year: a.year || '' }, ctx);
      if (!a.quantity && !a.packSize) return SL.countNone(lib, `${stockKey}|${u.unit}`, ctx);
      return SL.countAdd(lib, { key: stockKey, unit: u.unit, quantity: a.quantity, packSize: a.packSize, supplier: SL.supplierOf(v), year: a.year || '' }, ctx);
    }, name);
    if (!done) return 'That packet could not be saved.';
    toast(`${name}: ${what}`, { label: 'Undo', run: App.undo });
    return '';
  }

  // ── bought in: a planting's own source, and the lot and grower a variety is bought from (N2) ──
  /** Can this planting be said to be sown or bought in? A crop raised from seed or bought in as plants, not a live tray or a standing crop. */
  function canChoose(p, r) {
    const crop = r && r.c;
    if (!crop || r.rack || crop.micro || p.established === true) return false;
    const said = crop.plantingMaterial || (crop.material === 'bulb' ? 'bulb' : 'seed');
    return said === 'seed' || said === 'plant';
  }
  // a day's switch on a variety's card (js/seedcard.js) sets every planting of the day; a planting's own panel keeps its Seed | Bought in
  const FROM_WORDS = [['Seed', 'Sown on the farm: a sowing day, trays, mix and room on a bench, and seed counted with germination.'],
    ['Plugs', 'Plugs, plants or bare-root bought from a grower: no sowing, tray, mix or bench room. They go on Tasks as Plant out, on the day they go out, and Seeds counts them with the plan’s spare, rounded up to the lot they are sold in. A crop planted from plants says Plants.'],
    ['Mixed', 'Some plantings of the day sown and some bought in. Seed or Plugs sets them all, in one step with one Undo.'],
    ['Kept as planned', 'A crop bought in by default that has weeks in the nursery: sown here, its plants counted. Seed or Plants sets it.']];
  const fromHelp = () => UI.help(null, null, FROM_WORDS, { label: 'What Seed and Plugs mean', hook: 'from-help', card: { hook: 'from-help-card' } });
  /**
   * Where a planting stands: 'plant', bought in; 'seed', sown and its seed counted; 'kept', a crop bought in only by the library's
   * word (raspberry, blackberry) that has nursery work in its plan, which is kept as it was before N2: sown here, its plants counted
   * on Seeds. Neither Seed nor Bought in is pressed for it, and either writes the planting's own word.
   */
  const fromOf = q => { const eng = App.state.engine; return eng.boughtInOf(q) ? 'plant' : eng.startedFrom(q) === 'plant' ? 'kept' : 'seed'; };
  /**
   * Who a variety's plants are bought from, and the lot they are sold in. Asked where any of its plantings is bought in, or its crop is
   * planted from plants or bulbs; null elsewhere. Each is set at once, with Undo.
   */
  function boughtOf(v, crop) {
    const eng = App.state.engine, said = crop ? crop.plantingMaterial || (crop.material === 'bulb' ? 'bulb' : 'seed') : 'seed';
    if (said === 'seed' && !v.buyLot && !v.buyFrom && !App.state.plan.plantings.some(p => p.varietyId === v.id && eng.boughtInOf(p))) return null;
    const unit = said === 'bulb' ? 'bulbs' : said === 'clove' ? 'cloves' : said === 'piece' ? 'seed pieces' : 'plants';
    // read the variety as it stands when a field is changed, not as the card was drawn: a second one changed before the card is
    // drawn again would otherwise write the first one's value back over it
    const put = async (key, raw, label) => {
      const was = App.state.engine.variety(v.id) || v, after = { ...was };
      if (raw === '' || raw == null) delete after[key]; else after[key] = raw;
      if (JSON.stringify(after) === JSON.stringify(was)) return;
      if (!(await App.revise(label, [{ kind: 'variety', before: was, after }]))) redraw();
    };
    return {
      unit, from: v.buyFrom || '', lot: v.buyLot || '', hint: said === 'seed' ? 'The grower' : supplierShort(v) || 'The grower',
      setFrom: t => put('buyFrom', t, t ? `${v.name}: bought from ${t}` : `${v.name}: grower cleared`),
      setLot: t => {
        const n = Number(t);
        if (t !== '' && !(Number.isSafeInteger(n) && n > 0)) { toast('Sold in lots of: a whole number of ' + unit + ', 1 or more.'); return false; }
        put('buyLot', t === '' ? '' : n, t === '' ? `${v.name}: lot cleared` : `${v.name}: sold in lots of ${n}`);
        return true;
      }
    };
  }

  function download(m) {
    const cell = x => { const s = x == null ? '' : String(x); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = [['Crop', 'Variety', 'Supplier', 'Product code', 'To sow', 'Unit', 'On hand', 'Ordered', 'Short', 'By weight', 'Vendor size to cover short', 'Cost', 'First sowing', 'Plantings to sow', 'Plantings']];
    for (const r of m.need.rows) {
      if (!(r.toSow > 0)) continue;
      const v = r.variety, ms = r.unit === 'seeds' ? SL.measures(r.toSow, v) : { weight: '', packets: '' }, c = r.cover;
      // a plants line names whom it is bought from, and a product code only where that is the variety's own supplier (as the order sheet)
      const seed = r.unit === 'seeds' || r.unit === 'g', from = v ? (seed ? v.supplier || v.source || '' : SL.boughtFrom(r)) : '', house = seed || (!!v && from === SL.supplierOf(v));
      lines.push([cropName(r.crop), v ? v.name : '', from, v && house ? v.sku || '' : '', Math.round(r.toSow * 10) / 10, r.unit, r.onHand, r.onOrder, r.short, ms.weight, c ? c.text : '', c && c.cost != null ? c.cost.toFixed(2) : '', r.first ? E.d2s(r.first) : '', r.waiting, r.plantings]);
    }
    const blob = new Blob(['﻿' + lines.map(l => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }), filename = `seeds-required-${App.planYear()}-${E.d2s(new Date())}.csv`;
    const fallback = () => { const url = URL.createObjectURL(blob), a = h('a', { href: url, download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); };
    const downloads = root.claude && root.claude.use ? root.claude.use('downloads') : null;
    if (downloads) Promise.resolve(downloads).then(dl => dl.save({ filename, data: blob })).catch(error => { if (!error || error.code !== 'declined') fallback(); }); else fallback();
  }

  // ───────────────────────── the order sheet ─────────────────────────
  // What is short today, by supplier, in each supplier's own sizes. On a computer it is drawn beside what is on the way (js/seedorders.js);
  // the phone has it as a window over the page.
  /** The sheet and what it leaves out. added: varieties put on it that are not short. amounts, coverFor: js/seedlib.js, orderSheet. */
  function sheetOf(m, { added, amounts, coverFor }) {
    const rows = [...m.need.rows];
    for (const id of added) { const r = m.byV.get(id); if (r && !rows.includes(r)) rows.push(r); }
    const sheet = SL.orderSheet(rows, coverFor, amounts), pairs = root.LRFAudit.pairs(m.eng).size, waiting = App.waiting().length;
    const blind = [...new Set(m.need.rows.filter(r => r.unit === 'g' && r.plantings > r.established && !(r.planned > 0)).map(r => cropName(r.crop)))];   // no seed figure: not one recorded as using none
    const notes = [pairs ? `Seed for both plantings is counted where ground is booked twice (${pairs} pair${pairs === 1 ? '' : 's'} in the plan).` : '', waiting ? `${waiting} planting${waiting === 1 ? '' : 's'} waiting to be placed ${waiting === 1 ? 'is' : 'are'} not counted.` : '',
      blind.length ? `No seed is counted for ${blind.length} tray crop${blind.length === 1 ? '' : 's'} with no seed figure yet: ${blind.join(', ')}.` : '', 'Prices and sizes are as each supplier’s page gave them when it was last read.'].filter(Boolean);
    return { sheet, notes };
  }
  const todayWords = () => UI.dayLong(new Date()).replace(/^\w+ /, '');
  const orderSaid = (m, { sheet, notes }) => SL.orderText(sheet, { farm: m.plan.settings.farm || 'Farm', year: App.planYear(), date: todayWords(), notes });
  const saveOrder = sheet => saveText(`seed-order-${App.planYear()}-${E.d2s(new Date())}.csv`, '\ufeff' + SL.orderCsv(sheet), 'text/csv');
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into an order or an email.'); } catch (_) { toast('Copying is not available here. Use Print or Download.'); }
  }
  /** One supplier's lines go on the way, each size of packet a lot. True when it was done. */
  function markOrdered(g) {
    const said = `${g.name}: ${g.lines.length} line${g.lines.length === 1 ? '' : 's'}`;
    const done = App.editStock(`${said} marked as ordered`, (lib, ctx) => SL.orderLines(lib, g.lines, g.key ? g.name : '', ctx));
    if (done) toast(`${said} on the way`, { label: 'Undo', run: App.undo });
    return done;
  }
  /** Orders goes, and what was chosen on it and not ordered goes with it. */
  function shutOrders() {
    if (!ui.orders) return;
    ui.orders = false;
    root.LRFSeedOrders.leave();
  }
  let order = null;
  const framed = (() => { try { return root.self !== root.top; } catch (_) { return true; } })();
  function openOrder() {
    if (P.onPhone()) { root.LRFSowView.openPage('seeds'); Object.assign(ui, { orders: true, way: false, sel: null }); schedule(); return; }
    if (!P.onPhone()) { App.setView('seeds'); ui.orders = true; schedule(); return; }
    if (order) return;
    const amounts = {}, added = new Set(), host = h('div.od-scroll', { id: 'odScroll' }), sum = h('div.od-sum', { id: 'odSum' });
    const close = () => { if (!order) return; order = null; el.close(); el.remove(); };
    const build = () => { const m = model(); return { m, ...sheetOf(m, { added, amounts, coverFor: (amount, unit, v) => App.coverFor(amount, unit, v) }) }; };
    const text = () => { const { m, ...built } = build(); return orderSaid(m, built); };
    const orderGroup = g => { if (markOrdered(g)) for (const line of g.lines) { delete amounts[line.key]; added.delete(line.variety.id); } };
    const draw = () => {
      const { m, sheet, notes } = build(), top = host.scrollTop;
      clear(host);
      if (!sheet.groups.length && !sheet.loose.length) host.append(h('p.od-none', { id: 'odNone' }, 'Nothing is short: seed on hand and on order covers everything still to sow.'));
      for (const g of sheet.groups) {
        host.append(h('div.od-group', { dataset: { supplier: g.key || '-' } },
          h('div.od-head', h('b', g.name), h('span', `${g.lines.length} line${g.lines.length === 1 ? '' : 's'}`), h('span.grow'), g.unpriced ? h('small', `${g.unpriced} with no price on file`) : null, h('b.od-cost', g.cost > 0 ? SL.money(g.cost) : '—'),
            h('button.btn.small', { type: 'button', dataset: { ordered: g.key || '-' }, title: 'Adds each line to your seed stock as “on order”, in the amounts shown, so it is no longer short. One undo takes it back.', onclick: () => orderGroup(g) }, 'Mark as ordered')),
          h('table.od', h('tbody', g.lines.map(l => h('tr', { dataset: { line: l.key } },
            h('td.od-name', h('b', l.variety.name), h('small', cropName(l.crop))),
            h('td.od-sku', l.sku),
            h('td.od-n', { title: `Still to sow ${num(l.row.toSow, l.unit === 'g' ? 1 : 0)}, on hand ${num(l.row.onHand || 0)}, on order ${num(l.row.onOrder || 0)}` }, l.short > 0 ? `${num(l.short, l.unit === 'g' ? 1 : 0)} short` : 'not short'),
            h('td.od-amt', h('input', { type: 'number', min: 0, step: l.unit === 'g' ? 'any' : 1, value: amounts[l.key] != null ? amounts[l.key] : '', placeholder: String(l.short || 0), 'aria-label': `${l.variety.name}: amount to buy`, title: 'The amount to cover. Leave it empty for the shortfall.', dataset: { amount: l.key },
              onchange: e => { const raw = e.target.value.trim(); if (raw === '' || !(+raw >= 0)) delete amounts[l.key]; else amounts[l.key] = +raw; draw(); } }), h('small', l.unit === 'g' ? 'g' : SL.UNIT_WORD[l.unit] || l.unit)),
            h('td.od-size' + (l.sized ? '' : '.soft'), { title: l.sized ? `Covers ${num(l.amount, l.unit === 'g' ? 1 : 0)}: ${num(l.buy, l.unit === 'g' ? 1 : 0)} in all, the least cost among the sizes ${g.name} lists.` : 'This supplier’s sizes are not on file for this variety.' }, l.text || 'size not on file'),
            h('td.od-n.od-cost', l.cost != null ? SL.money(l.cost) : '—'))))))); 
      }
      if (sheet.loose.length) {
        host.append(h('div.od-group', { dataset: { supplier: 'loose' } },
          h('div.od-head', h('b', 'No variety chosen'), h('span', `${sheet.loose.length} line${sheet.loose.length === 1 ? '' : 's'}`), h('span.grow'), h('small', 'nothing to order by name until a variety is picked')),
          h('table.od', h('tbody', sheet.loose.map(l => h('tr', h('td.od-name', h('b', cropName(l.crop))), h('td.od-sku'), h('td.od-n', `${num(l.amount, l.unit === 'g' ? 1 : 0)} ${l.unit === 'g' ? 'g' : SL.UNIT_WORD[l.unit] || l.unit}`), h('td'), h('td'), h('td')))))));
      }
      host.scrollTop = top;
      // a variety that is not short can be added: a top-up
      const on = new Set(sheet.groups.flatMap(g => g.lines.map(l => l.variety.id))), rest = m.live.filter(v => !on.has(v.id) && m.byV.get(v.id) && ['seeds', 'g'].includes(m.byV.get(v.id).unit)).sort((a, b) => cropName(m.eng.crop(a.cropId)).localeCompare(cropName(m.eng.crop(b.cropId))) || String(a.name).localeCompare(String(b.name)));
      const pick = h('select', { id: 'odAdd', 'aria-label': 'Add a variety to the sheet' }, h('option', { value: '' }, 'Add a variety that is not short…'), rest.map(v => h('option', { value: v.id }, `${cropName(m.eng.crop(v.cropId))} · ${v.name}`)));
      const qtyBox = h('input', { type: 'number', min: 1, step: 1, id: 'odAddQty', placeholder: 'amount', 'aria-label': 'Amount to buy' });
      const addLine = () => { const r = m.byV.get(pick.value), n = +qtyBox.value; if (!r || !(n > 0)) { UI.toast('Choose a variety and an amount.'); return; } added.add(pick.value); amounts[r.key] = n; draw(); };
      const totalItems = sheet.lines + sheet.loose.length;
      const looseSuffix = sheet.loose.length ? ` (+ ${sheet.loose.length} without a variety, ${totalItems} in all)` : '';
      const totalSummary = sheet.lines
        ? `${SL.money(sheet.cost)} for ${sheet.lines - sheet.unpriced} of ${sheet.lines} line${sheet.lines === 1 ? '' : 's'}, from ${sheet.groups.length} supplier${sheet.groups.length === 1 ? '' : 's'}${looseSuffix}`
        : sheet.loose.length
          ? `${totalItems} without a variety (nothing to order by name)`
          : 'Nothing to order';
      UI.add(clear(sum),
        h('div.od-add', pick, qtyBox, h('button.btn.small', { type: 'button', id: 'odAddBtn', onclick: addLine }, 'Add')),
        h('b.au-sumhead', { id: 'odTotal' }, totalSummary),
        sheet.unpriced ? h('p.au-line', { id: 'odUnpriced' }, `${sheet.unpriced} line${sheet.unpriced === 1 ? ' has' : 's have'} no price on file, so ${sheet.unpriced === 1 ? 'it is' : 'they are'} not in that total.`) : null,
        h('p.au-fine', { id: 'odNotes' }, `As of ${todayWords()}: what the plan still has to sow, less seed on hand and on order. ${notes.join(' ')}`));
    };
    const el = h('dialog.dialog.bk.wide.order', { id: 'orderDlg', oncancel: e => { e.preventDefault(); close(); } },
      h('button.icon-btn.close', { type: 'button', id: 'odClose', 'aria-label': 'Close', title: 'Close. Nothing is changed.', onclick: () => close() }, '×'),
      h('h2', 'Seed to order'),
      h('p.dlg-lead', 'What is short today, by supplier, in its own sizes at the least cost. Mark a supplier ordered once the order is placed, and its lines stop counting as short.'),
      host, sum,
      h('div.dialog-actions',
        framed ? null : h('button.btn', { type: 'button', id: 'odCsv', onclick: () => saveOrder(build().sheet) }, 'Download (.csv)'),
        framed ? null : h('button.btn', { type: 'button', id: 'odPrint', onclick: () => printText(text()) }, 'Print'),
        h('span.grow'),
        h('button.btn', { type: 'button', id: 'odDone', onclick: () => close() }, 'Close'),
        h('button.btn.primary', { type: 'button', id: 'odCopy', onclick: () => copyText(text()) }, 'Copy')));
    order = { el, draw, close, text, sheet: () => build().sheet, amounts };
    document.body.append(el); el.showModal(); draw();
  }
  function saveText(filename, text, type) {
    const blob = new Blob([text], { type }), fallback = () => { const url = URL.createObjectURL(blob), a = h('a', { href: url, download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); };
    const downloads = root.claude && root.claude.use ? root.claude.use('downloads') : null;
    if (downloads) Promise.resolve(downloads).then(dl => dl.save({ filename, data: blob })).catch(error => { if (!error || error.code !== 'declined') fallback(); }); else fallback();
  }
  function printText(text) {
    let sheet = $('printSheet');
    if (!sheet) { sheet = h('div', { id: 'printSheet' }); document.body.append(sheet); }
    sheet.textContent = text;
    document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); root.removeEventListener('afterprint', done); };
    root.addEventListener('afterprint', done);
    try { root.print(); } catch (_) { UI.toast('Printing is not available in this view. Copy the sheet instead.'); }
    setTimeout(done, 1500);
  }

  // ───────────────────────── a seed lot in one line ─────────────────────────
  // Variety, supplier, amount, year: Enter saves. The variety is found as it is typed; one that is not in the library yet asks
  // for its crop and is added with the lot, in the same step. The line is built once and reads the plan as it is used. It is
  // opened from Add, and stays open for the next packet of the box.
  const quick = { varietyId: '', hits: [], at: 0, open: false, status: 'usable' };
  function showQuick(open) {
    $('sdQuick').hidden = !open;
    if (open) $('qlVariety').focus();
    else { $('qlSay').textContent = ''; const back = document.querySelector('#sdHead [data-key="add"]'); if (back) back.focus({ preventScroll: true }); }
  }
  function initQuick() {
    const host = $('sdQuick');
    if (!host) return;
    const eng = () => App.state.engine, live = () => App.state.plan.varieties.filter(v => v.active !== false && !v.deleted);
    const vendor = h('input', { id: 'qlVendor', type: 'text', placeholder: 'Supplier', autocomplete: 'off', spellcheck: false, 'aria-label': 'Supplier', list: 'qlVendors' }), vendors = h('datalist', { id: 'qlVendors' });
    const name = h('input', { id: 'qlVariety', type: 'text', placeholder: 'Variety', autocomplete: 'off', spellcheck: false, role: 'combobox', 'aria-label': 'Variety', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': 'qlList' });
    const tag = h('span.np-sd-q-crop'), listbox = h('ul.np-sd-q-list', { id: 'qlList', role: 'listbox', hidden: true });
    const cropPick = h('select', { id: 'qlCrop', hidden: true, 'aria-label': 'Crop of the new variety' });
    const year = h('input', { id: 'qlYear', type: 'number', min: 1900, max: 2200, step: 1, placeholder: 'Year', title: 'The year the seed was packed for, or bought', 'aria-label': 'Year', value: new Date().getFullYear() });
    const amount = h('input', { id: 'qlAmount', type: 'number', min: 0, step: 1, placeholder: 'Seeds', 'aria-label': 'Amount' }), unitWord = h('span', 'seeds');
    const where = P.segment('Where the seed is', [['usable', 'On hand'], ['ordered', 'Ordered']], quick.status, id => { quick.status = id; for (const b of where.children) b.setAttribute('aria-pressed', String(b.dataset.where === id)); });
    [...where.children].forEach((b, i) => { b.dataset.where = ['usable', 'ordered'][i]; });
    const say = h('p.np-sd-say', { id: 'qlSay', role: 'status', 'aria-live': 'polite' });
    const addKey = P.key('Add the packet', null, { look: 'pale' }), shutKey = P.key('', () => showQuick(false), { icon: 'close', look: 'quiet', label: 'Close without adding a packet' });
    Object.assign(addKey, { type: 'submit', id: 'qlAdd' });
    shutKey.id = 'qlClose';
    const form = h('form', { novalidate: true, autocomplete: 'off', 'aria-label': 'Add a packet', onsubmit: e => { e.preventDefault(); save(); }, onkeydown: e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); showQuick(false); } } },
      h('div.np-sd-q-name', name, tag, listbox), cropPick, vendor, vendors, h('label.np-sd-q-amount', amount, unitWord), year, where, addKey, shutKey);
    add(host, form, say);

    const picked = () => (quick.varietyId ? eng().variety(quick.varietyId) : null);
    const typedMatch = () => { const key = SL.norm(name.value); return key ? live().filter(v => SL.norm(v.name) === key) : []; };
    function shownUnit() {
      const v = picked();
      return v ? displayUnitOf(v) : unitFor(cropPick.value ? eng().crop(cropPick.value) : null);
    }
    function sync() {
      const v = picked();
      const u = shownUnit();
      const su = SL.stockUnit(u);
      const fresh = !v && !!name.value.trim() && !typedMatch().length && !quick.open;
      tag.textContent = v ? cropName(eng().crop(v.cropId)) : '';
      cropPick.hidden = !fresh;
      if (fresh && !cropPick.options.length) add(cropPick, h('option', { value: '' }, 'Crop of this new variety…'), sortedCrops().map(c => h('option', { value: c.id }, c.name)));
      unitWord.textContent = u === 'g' ? 'grams' : SL.UNIT_WORD[u] || u;
      amount.placeholder = UNIT_PLACEHOLDER[u] || 'Seeds';
      amount.step = su === 'g' ? 'any' : 1;
    }
    /** Varieties that fit what is typed: every word found in the name, crop or supplier; names that start with it first, the typed vendor's own first among equals. */
    function find(text) {
      const words = SL.norm(text).split(' ').filter(Boolean), want = SL.supplierKey(vendor.value), q = SL.norm(text);
      if (!words.length) return [];
      const out = [];
      for (const v of live()) {
        const crop = eng().crop(v.cropId), n = SL.norm(v.name), hay = `${n} ${SL.norm(cropName(crop))} ${SL.norm(v.supplier || v.source || '')} ${SL.norm(v.sku || '')}`;
        if (!words.every(w => hay.includes(w))) continue;
        const rank = (n === q ? 0 : n.startsWith(q) ? 1 : n.split(' ').some(part => part.startsWith(words[0])) ? 2 : 3) * 2 + (want && SL.supplierKey(v.supplier || v.source || '') === want ? 0 : 1);
        out.push({ v, crop, rank });
      }
      return out.sort((a, b) => a.rank - b.rank || String(a.v.name).localeCompare(String(b.v.name))).slice(0, 8);
    }
    function show() {
      const text = name.value.trim();
      quick.hits = find(text);
      const exact = quick.hits.some(x => SL.norm(x.v.name) === SL.norm(text));
      const rows = quick.hits.map((x, i) => h('li', { role: 'option', id: 'qlOpt' + i, 'aria-selected': String(i === quick.at), dataset: { at: i } },
        T.el({ varietyId: x.v.id, color: eng().cropColor(x.crop), label: x.v.name, size: 40 }), h('b', x.v.name), h('span', cropName(x.crop)), h('small', supplierShort(x.v))));
      if (text && !exact) rows.push(h('li', { role: 'option', id: 'qlOpt' + quick.hits.length, 'aria-selected': String(quick.at === quick.hits.length), dataset: { at: quick.hits.length } }, h('b', `New variety: ${text}`), h('span', 'choose its crop next')));
      quick.open = rows.length > 0;
      if (quick.at >= rows.length) quick.at = 0;
      clear(listbox); add(listbox, rows);
      for (const li of listbox.children) li.setAttribute('aria-selected', String(+li.dataset.at === quick.at));
      listbox.hidden = !quick.open; name.setAttribute('aria-expanded', String(quick.open));
      if (quick.open) name.setAttribute('aria-activedescendant', 'qlOpt' + quick.at); else name.removeAttribute('aria-activedescendant');
    }
    function shut() { quick.open = false; listbox.hidden = true; name.setAttribute('aria-expanded', 'false'); name.removeAttribute('aria-activedescendant'); }
    function choose(i) {
      const hit = quick.hits[i];
      shut();
      if (hit) {
        quick.varietyId = hit.v.id; name.value = hit.v.name;
        if (!vendor.value.trim()) vendor.value = hit.v.supplier || (hit.v.source === 'Farm entry' ? '' : hit.v.source) || '';
        sync(); say.textContent = ''; (year.value ? amount : year).focus();
      } else { quick.varietyId = ''; sync(); cropPick.focus(); }   // a new variety: its crop is asked for next
    }
    name.addEventListener('input', () => { quick.varietyId = ''; quick.at = 0; say.textContent = ''; show(); sync(); });
    name.addEventListener('focus', () => { if (!quick.varietyId && name.value.trim()) { show(); sync(); } });
    name.addEventListener('keydown', e => {
      const n = listbox.children.length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!quick.open) { show(); return; } quick.at = (quick.at + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; show(); const on = listbox.children[quick.at]; if (on) on.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter' && quick.open) { e.preventDefault(); choose(quick.at); }
      else if (e.key === 'Escape' && quick.open) { e.stopPropagation(); shut(); sync(); }
    });
    // leaving the field with a name typed in full is choosing it, when only one variety has that name
    name.addEventListener('blur', () => setTimeout(() => { if (form.contains(document.activeElement) && document.activeElement === name) return; if (!quick.varietyId) { const same = typedMatch(); if (same.length === 1) { quick.varietyId = same[0].id; name.value = same[0].name; if (!vendor.value.trim()) vendor.value = same[0].supplier || ''; } } shut(); sync(); }, 120));
    listbox.addEventListener('pointerdown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); choose(+li.dataset.at); } });
    cropPick.addEventListener('change', () => { sync(); say.textContent = ''; if (cropPick.value) (year.value ? amount : year).focus(); });
    vendor.addEventListener('focus', () => { clear(vendors); add(vendors, knownVendors().map(v => h('option', { value: v }))); });

    function save() {
      if (App.isSample()) { say.textContent = 'This is the sample plan. Load your own first.'; return; }
      const block = App.stockBlock();
      if (block) { say.textContent = block; return; }
      if (quick.open && quick.hits.length && !quick.varietyId) { choose(quick.at); return; }
      if (!quick.varietyId) { const same = typedMatch(); if (same.length === 1) quick.varietyId = same[0].id; else if (same.length > 1) { say.textContent = `${same.length} varieties are called ${name.value.trim()}. Choose one from the list.`; name.focus(); show(); return; } }
      const ctx = { now: new Date().toISOString(), uid: App.uid, year: App.planYear(), name: '' };
      const before = App.state.plan.seedInventory || null;
      const u = shownUnit();
      const su = SL.stockUnit(u);
      let done;
      try { done = SL.quickLot(App.state.plan, App.inventoryNow(), { varietyId: quick.varietyId, name: name.value, cropId: cropPick.value, vendor: vendor.value, year: year.value, quantity: amount.value, unit: su, status: quick.status }, ctx); }
      catch (error) {
        say.textContent = error.message || 'That lot could not be added.';
        const el = /crop/i.test(say.textContent) && !quick.varietyId && name.value.trim() ? cropPick : /Variety/.test(say.textContent) ? name : /year/i.test(say.textContent) ? year : amount;
        if (el === cropPick) { shut(); sync(); }
        el.focus();
        return;
      }
      const v = done.variety;
      const what = `${stockDisplay(done.lot.quantity, u)} of ${v.name}`;
      const state = quick.status === 'ordered' ? 'on order' : 'on hand';
      const ops = [...(done.added ? [{ kind: 'variety', before: null, after: done.added }] : []), { kind: 'inventory', before, after: done.inventory }];
      if (!App.commit(`${what} ${state}`, ops, { unchecked: true })) { say.textContent = 'That lot could not be added.'; return; }
      toast(`${what} ${state}${done.added ? `. ${v.name} was added to the library under ${cropName(eng().crop(v.cropId))}` : ''}`, { label: 'Undo', run: App.undo });
      // ready for the next packet: vendor, year and where it is stay; the list shows the variety just added to
      quick.varietyId = ''; name.value = ''; amount.value = ''; cropPick.value = ''; shut(); sync();
      say.textContent = `Added: ${what} ${state}.`;   // the same word for the button and for Enter
      root.LRFSeedPage.showAll(); ui.closed.delete(v.cropId); ui.sel = { type: 'variety', id: v.id }; redraw();
      name.focus();
    }
    sync();
  }

  function init() {
    initQuick();
    root.LRFSeedPage.init();
    App.on('plan', () => {
      ui.rev++;
      looseCache = null;
      if (App.state.view === 'seeds') schedule();
      else ui.dirty = true;
      if (order) order.draw();
    });
    App.on('view', () => {
      if (App.state.view === 'seeds') schedule();
      else shutOrders();
    });
  }
  /** For js/seedpage.js, which draws the page. */
  const page = { ui, schedule, sheetOf, orderSaid, saveOrder, copyText, printText, markOrdered, framed, redraw, select, supplierShort, noStart, daysText, stockDisplay, cropName, toStart, openVariety, openImporter, openOrder, shutOrders, showQuick, receiveAll, refile, unitChoice, cardKit, setStart, download: () => download(model()), BASIS_TEXT, serviceReady };
  root.LRFSeeds = { init, render, loose, openImporter, openVariety, openSettings, openOrder, order: () => order, service, serviceReady, linkHow, linkFailure, planningLine, select, showFound: to => root.LRFSeedPage.showFound(model(), to), drawn: () => root.LRFSeedPage.drawn(), page };
})(window);
