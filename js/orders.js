/* Orders in Forecast. The synced plan is read only. No planning request is an order. */
(function(root) {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c => '&#'+c.charCodeAt(0)+';');
  const cash = n => '$'+(n/100).toFixed(2);
  const date = day => new Date(day+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
  const line = (l,n) => Math.floor((l.cents*n+500)/1000);
  const holdOf = l => l.approved ?? l.requested;
  const total = o => o.lines.reduce((sum,l) => sum+line(l,l.final ?? holdOf(l)),0);
  const label = {pending:'Needs review',reserved:'To pack',final:'Final',declined:'Declined'};
  const units = (l,n) => (n/1000)+' '+esc(l.unit);
  const button = (key,text,extra='') => `<button type="button" data-go="${key}" ${extra}>${text}</button>`;
  const sku = h => h.cropId+'|'+h.unit+(h.thing?'|'+h.thing:'');
  function harvestOf(app,F) {
    const eng = app.state.engine;
    const weekly = new Map();
    const mapped = new Map();
    const rows = F.kept(eng,{use:'commercial'}).rows;
    for (const r of rows) {
      const code = r.cropId+(r.thing?'_'+r.thing:'')+'|'+r.unit;
      mapped.set(code,mapped.has(code) && mapped.get(code)!==sku(r) ? null : sku(r));
    }
    for (const h of app.harvestEntries()) {
      const p = eng.planting(h.plantingId);
      if (!p || F.useOf(eng,p).personal || !h.marketable) continue;
      const row = h.cropId+(h.thing?'_'+h.thing:'');
      if (mapped.get(row+'|'+h.unit) !== sku(h)) continue;
      const d = new Date(h.date);
      d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
      const week = d.toISOString().slice(0,10);
      const key = sku(h)+'|'+week;
      if (!weekly.has(key)) weekly.set(key,{row,sku:sku(h),unit:h.unit,week,picked:0});
      weekly.get(key).picked += Math.floor(h.marketable*1000+1e-7);
    }
    return [...weekly.values()];
  }

  // A pending request is a picking target only. Count free stock once per crop and week.
  function pickTotals(view) {
    const groups = new Map();
    for (const o of view.orders) {
      if (o.state !== 'pending') continue;
      for (const l of o.lines) {
        const key = JSON.stringify([o.week,l.row,l.unit]);
        if (!groups.has(key)) {
          const s = view.stock.find(x => x.week===o.week && x.row===l.row && x.unit===l.unit);
          groups.set(key,{week:o.week,row:l.row,name:l.name,unit:l.unit,free:s?.free ?? 0,held:s?.held ?? 0,requested:0,parts:[]});
        }
        const g = groups.get(key);
        g.requested += l.requested;
        g.parts.push({day:o.day,key:o.key,index:o.lines.indexOf(l),name:o.name,variety:l.variety,amount:l.requested});
      }
    }
    return [...groups.values()].map(g => ({...g,need:Math.max(0,g.requested-g.free),
      parts:g.parts.sort((a,b)=>a.day.localeCompare(b.day))})).sort((a,b) =>
      a.parts[0].day.localeCompare(b.parts[0].day) || a.name.localeCompare(b.name));
  }
  function localDay() {
    const now = new Date();
    return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  }

  // Allocate whole selling increments by largest remainder. The grower must still confirm.
  function shareAvailable(parts,free,unit) {
    const byWeight = ['oz','lb'].includes(unit);
    const step = byWeight ? 1 : 1000;
    const units = parts.map(p => p.amount/step);
    const sum = units.reduce((a,b)=>a+b,0);
    if (!sum) return units;
    const have = Math.min(sum,Math.max(0,Math.floor(free/step)));
    const shares = units.map((n,i)=>({i,n:Math.floor(have*n/sum),extra:(have*n)%sum}));
    let left = have-shares.reduce((a,b)=>a+b.n,0);
    const ranked = [...shares].sort((a,b)=>b.extra-a.extra || a.i-b.i);
    for (const share of ranked) {
      if (left<=0) break;
      if (share.n<units[share.i]) { share.n++; left--; }
    }
    return shares.map(x=>x.n*step);
  }
  function pickSources(app,F,g,today) {
    const age = (Date.parse(today)-Date.parse(g.week))/86400000;
    if (!(age >= 0 && age < 7)) return [];
    const eng = app.state.engine;
    const rows = F.kept(eng,{use:'commercial'}).rows.filter(r =>
      r.unit===g.unit && r.cropId+(r.thing?'_'+r.thing:'')===g.row);
    if (rows.length!==1) return [];
    const r = rows[0], sources = new Map();
    for (const {p} of r.plantings) {
      if (p.date>today || F.useOf(eng,p).personal || !eng.bedOf(p.bedId)) continue;
      if (!app.harvestProducts(p).some(h=>h.unit===g.unit && h.thing===(r.thing||''))) continue;
      sources.set(p.id,{plantingId:p.id,thing:r.thing||'',unit:r.unit,
        label:app.bedLabel(eng.bedOf(p.bedId))+' · '+app.cropLabel(p)+' · '+p.date});
    }
    return [...sources.values()];
  }
  function savePick(app,F,g,choice,marketable,culls,id,today) {
    // Use the normal planner commit for undo, sync, planting locks and count validation.
    const found = pickSources(app,F,g,today).find(p=>p.plantingId===choice.plantingId &&
      p.thing===choice.thing && p.unit===choice.unit && p.label===choice.label);
    if (!found || ![marketable,culls].every(n=>Number.isFinite(n)&&n>=0&&n<=100000&&
      (F.counted(g.unit)?Number.isInteger(n):Math.abs(n*1000-Math.round(n*1000))<1e-7)) ||
      !(marketable+culls)) return false;
    const {plantingId,thing,unit} = found;
    return app.recordHarvest({id,plantingId,thing,unit,date:today,marketable,culls});
  }
  function visible(app) {
    const service = app.linkService?.();
    return !!service?.key && new URL(service.base).pathname === '/' && !!app.sync()?.chefOrigin?.();
  }
  function open(app,F) {
    if (!visible(app)) return;
    const base = app.linkService().base;
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-label','Restaurant orders');
    dialog.className = 'fo-dialog';
    dialog.innerHTML = '<form method="dialog"><button class="btn">Back to Forecast</button></form><section></section>';
    document.body.append(dialog);
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
    mount(dialog.querySelector('section'),async input => {
      const stamp = app.sync()?.chefBase?.();
      if (!stamp || !visible(app) || app.linkService().base !== base) throw Error('Finish Cloud sync, then refresh orders.');
      const response = await fetch(base.replace(/\/$/,'')+'/orders',{method:'POST',cache:'no-store',redirect:'error',credentials:'omit',
        headers:{authorization:'Bearer '+app.linkService().key,'x-lrf-base':stamp,'content-type':'application/json'},
        signal:AbortSignal.timeout(20000),body:JSON.stringify({input,harvest:harvestOf(app,F)})});
      const result = await response.json().catch(()=>null);
      if (!response.ok || !result?.orders || app.sync()?.chefBase?.() !== stamp || app.linkService()?.base !== base) {
        throw Error(result?.error || 'Refresh to confirm this order.');
      }
      return result;
    },{app,F,base});
  }
  function mount(host,call,source) {
    host.classList.add('fo');
    let data, selected, busy = false, error = '', filter = 'work', confirm = '', timer;
    const active = () => data?.orders.find(o => o.key === selected);
    const $ = s => host.querySelector(s);
    const stock = (o,l) => data.stock.find(s => s.week===o.week && s.row===l.row && s.unit===l.unit);
    function list() {
      return data.orders.filter(o => filter==='all' || (filter==='work' && (o.state==='pending' || o.state==='reserved')) ||
        (filter==='books' && o.invoice));
    }
    function summary(o) {
      const i = o.invoice;
      if (!i) return label[o.state];
      if (i.state==='created') return 'Invoice #'+esc(i.number);
      if (i.state==='check') return 'Check QuickBooks';
      return 'Invoice queued';
    }
    function invoice(o) {
      const j = o.invoice;
      if (!j) return '';
      return `<div class="fo-invoice"><b>${summary(o)}</b>
        <small>${j.reason ? esc(j.reason) : j.state==='created'?'Created in QuickBooks · no email sent':'Waiting for QuickBooks confirmation'}</small>
        ${j.state==='check' && !j.id && data.mode!=='off'?button('retry','Retry same invoice'):''}</div>`;
    }

    function offersFor(o) {
      const fields = [...host.querySelectorAll('[data-offer]')];
      if (fields.length!==o.lines.length) return null;
      const cap = new Map();
      let subtotal = 0,valid = true, changed = false;
      const amounts = o.lines.map((l,i)=>{
        const field=fields[i],n=Math.round(field.valueAsNumber*1000);
        const key=JSON.stringify([l.row,l.unit]);
        const rest=(cap.get(key) ?? stock(o,l)?.free ?? 0)-n;
        cap.set(key,rest);
        const good=field.validity.valid && (!n || line(l,n)>0);
        if (!good || (n>0 && rest<0)) valid=false;
        if (n!==l.requested) changed=true;
        const v=good?line(l,n):0;
        subtotal+=v;
        $(`#fo-value-${i}`).textContent=good?cash(v):'—';
        return n;
      });
      $('#fo-total').textContent=valid?cash(subtotal):'—';
      $('[data-go="approve"]').disabled=changed || !valid || !subtotal || data.mode==='off';
      const hold=$('[data-go="reserve"]');
      hold.disabled=!valid || !subtotal;
      hold.textContent=changed?'Reserve adjusted order · '+(valid?cash(subtotal):'check amounts'):'Approve · weigh when packing';
      $('#fo-impact').textContent=!valid?'Check amounts against free stock and the request.':!subtotal?'Decline an empty order.':changed?
        'The chef will see the reduced amounts. Billing waits until packing.':'Confirm all quantities now or hold for packing.';
      return valid && subtotal ? amounts : null;
    }
    function suggest(o) {
      const groups=pickTotals(data);
      o.lines.forEach((l,i)=>{
        const g=groups.find(g=>g.week===o.week && g.row===l.row && g.unit===l.unit);
        const part=g.parts.findIndex(x=>x.key===o.key && x.index===i);
        $(`[data-offer="${i}"]`).value=shareAvailable(g.parts,g.free,g.unit)[part]/1000;
      });
      offersFor(o);
    }
    function review(o) {
      if (!o) return '<div class="fo-panel"><h3>No orders here</h3><p>Refresh to check for new requests.</p></div>';
      const pack = o.state==='reserved';
      const pending = o.state==='pending';
      const requested = l => o.lines.filter(x => x.row===l.row && x.unit===l.unit).reduce((n,x) => n+holdOf(x),0);
      const short = o.lines.some(l => (stock(o,l)?.free || 0) < requested(l));
      const competing = pending && pickTotals(data).filter(g=>g.need && g.parts.some(x=>x.key===o.key));
      const note = o.note ? `<p class="fo-note">${esc(o.note)}</p>` : '';
      const item = (l,i) => {
        const s = stock(o,l);
        const n = l.final ?? holdOf(l);
        const shortage = pending && (s?.free || 0) < requested(l);
        const remains = s ? s.free + (pack ? requested(l) : 0) : 0;
        return `<div class="fo-item"><div class="fo-row"><div><b>${esc(l.name)}</b>${l.variety?' · '+esc(l.variety):''}
        <small>${units(l,n)} × ${cash(l.cents)}${n!==l.requested?' · requested '+units(l,l.requested):''}</small>
        ${pack||pending?`<small class="${shortage?'fo-warn':''}">${units(l,remains)} available for this order</small>`:''}
        </div><b id="fo-value-${i}">${cash(line(l,n))}</b></div>
        ${pending?`<div class="fo-pack"><label>Reserve (${esc(l.unit)})
          <input type="number" required min="0" max="${n/1000}" step="${['lb','oz'].includes(l.unit)?'0.001':'1'}" value="${n/1000}" data-offer="${i}" inputmode="decimal"></label></div>`:''}
        ${pack?`<div class="fo-pack"><label>Packed (${esc(l.unit)}) <input data-pack="${i}" type="number" required min="0" max="${n/1000}"
          step="${['lb','oz'].includes(l.unit)?'0.001':'1'}" value="${n/1000}" inputmode="decimal"></label>
        <label><input type="checkbox" data-checked="${i}"> Packed</label>
        <label hidden id="fo-left-${i}"><input type="checkbox" data-loss="${i}"> Record the rest as loss</label></div>`:''}</div>`;
      };
      const allow = data.mode!=='off';
      const controls = pending ? `${competing.length?`<div class="fo-note">
        ${competing.map(g=>`<small><b>${esc(g.name)}</b> · ${units(g,g.free)} free for ${units(g,g.requested)} requested · ${units(g,g.held)} already held</small>`).join('')}
        <div class="fo-pack">${button('share','Suggest proportional split')}${button('picks','Pick list')}</div></div>`:''}
        <p id="fo-impact" role="status"></p>
        ${button('approve','Final · approve & invoice',`class="fo-main" ${short||!allow?'disabled':''}`)}
        ${button('reserve','Approve · weigh when packing',short?'disabled':'')}` :
        pack ? `<p>Check each packed line. Unpacked quantities return to stock unless marked as loss.</p>
          ${button('pack','Finish packing & invoice',`class="fo-main" ${allow?'':'disabled'}`)}` : '';
      const ask = confirm==='decline'?'Decline and release this order?' : 'Create the '+cash(total(o))+' invoice in QuickBooks?';
      const action = confirm ? `<p>${ask}</p>${button('yes',confirm==='decline'?'Confirm decline':'Approve & invoice','class="fo-main"')}${button('back','Go back')}` :
        controls + (pending||pack ? button('decline','Decline order','class="fo-quiet"') : '');
      return `<section class="fo-panel"><div class="fo-row"><h3>${esc(o.name)}</h3><b class="fo-state">${label[o.state]}</b></div>
        <small>Delivery requested for ${date(o.day)}</small>${note}
        ${o.lines.map(item).join('')}<div class="fo-row fo-total"><b>${pack?'Packed total':pending?'Proposed total':o.state==='declined'?'Declined total':'Final total'}</b>
        <b id="fo-total">${cash(total(o))}</b></div>${invoice(o)}
        <div class="fo-actions">${action}</div></section>`;
    }

    let forms = [];
    function pickList() {
      const groups = pickTotals(data);
      forms = [];
      return `<section class="fo-panel"><h3>Pick for orders</h3>
        <small>Pending requests by delivery week. Existing holds are protected. Confirm the variety at the bed. Recording a pick does not approve an order.</small>
        ${groups.map((g,i)=>{
          const options = g.need && source ? pickSources(source.app,source.F,g,localDay()) : [];
          forms[i] = {g,options,id:options.length?crypto.randomUUID():null};
          return `<div class="fo-item"><div class="fo-row"><b>${esc(g.name)}</b><b>${g.need?'Pick '+units(g,g.need):'Covered'}</b></div>
            <small>Week of ${date(g.week)} · ${units(g,g.requested)} requested · ${units(g,g.free)} free · ${units(g,g.held)} held</small>
            ${g.need && g.free>0 ? `<small>Proportional split · ${shareAvailable(g.parts,g.free,g.unit).map((n,j)=>esc(g.parts[j].name)+' '+units(g,n)).join(' · ')}. Open each order to confirm.</small>`:''}
            <div class="fo-pack">${g.parts.map(p=>button('fromPack',esc(p.name)+' · '+date(p.day)+' · '+units(g,p.amount)+(p.variety?' · '+esc(p.variety):''),`data-key="${esc(p.key)}"`)).join('')}</div>
            ${options.length?`<details><summary>Record today’s harvest</summary>
              <form data-pick="${i}">
                <select aria-label="Harvest planting" style="max-width:100%" required>
                  <option value="">Choose a bed and planting</option>
                  ${options.map((p,j)=>`<option value="${j}">${esc(p.label)}</option>`).join('')}
                </select>
                ${['Marketable','Culls'].map((label,j)=>`<label>${label} (${esc(g.unit)}) <input type="number" inputmode="decimal" required min="0" max="100000" step="${source.F.counted(g.unit)?1:0.001}" value="${j?'0':''}"></label>`).join('')}
                <button type="submit" class="fo-main">Save harvest</button>
                <small role="status"></small>
              </form></details>`:g.need?'<small>Check the delivery week and commercial planting in Forecast before recording a pick.</small>':''}
          </div>`;
        }).join('')||'<p>No requests waiting for approval.</p>'}
        </section>`;
    }
    function packingList() {
      const groups = new Map();
      for (const o of data.orders.filter(x => x.state==='reserved')) {
        for (const l of o.lines) {
          if (!holdOf(l)) continue;
          const key = [o.day,l.row,l.variant,l.unit].join('|');
          if (!groups.has(key)) groups.set(key,{day:o.day,...l,amount:0,parts:[]});
          const g = groups.get(key);
          g.amount += holdOf(l);
          g.parts.push({key:o.key,name:o.name,amount:holdOf(l)});
        }
      }
      const rows = [...groups.values()].sort((a,b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name));
      return `<div class="fo-panel"><h3>Pack by kitchen</h3>
        <div class="fo-actions">${data.orders.filter(o=>o.state==='reserved').sort((a,b)=>a.day.localeCompare(b.day)).map(o=>
          button('fromPack',`<div class="fo-row"><b>${esc(o.name)}</b><b>${cash(total(o))}</b></div><small>${date(o.day)} · ${o.lines.length} to check</small>`,`data-key="${esc(o.key)}"`)).join('')||'<p>No crates waiting.</p>'}</div>
        <div class="fo-item"><h3>Pack by crop</h3></div><small>Approved orders still waiting for a final quantity. Choose a kitchen to finish packing.</small>
        ${rows.map(g => `<div class="fo-item"><div class="fo-row"><b>${esc(g.name)}${g.variety?' · '+esc(g.variety):''}</b>
          <b>${units(g,g.amount)}</b></div><small>${date(g.day)}</small><div class="fo-pack">
          ${g.parts.map(p => button('fromPack',esc(p.name)+' · '+units(g,p.amount),`data-key="${p.key}"`)).join('')}</div></div>`).join('') ||
            '<p>Nothing is waiting for packing.</p>'}</div>`;
    }
    function supply() {
      const rows = data.stock.filter(s => s.picked || s.held || s.out || s.other).sort((a,b) => b.week.localeCompare(a.week));
      return `<div class="fo-panel"><h3>Marketable harvest</h3><small>Monday through Sunday. Record farm stand sales and other use once. No carryover between weeks.</small>
        ${rows.map(s => `<div class="fo-item"><div class="fo-row"><b>${esc(s.row.replaceAll('_',' '))} · ${date(s.week)}</b><b>${units(s,s.free)} free</b></div>
        <small>${units(s,s.picked)} harvested · ${units(s,s.held)} held · ${units(s,s.out)} final · ${units(s,s.other)} other</small>
        ${s.free>0?`<details><summary>Record other use</summary><form data-stock="${data.stock.indexOf(s)}">
          <select aria-label="Reason"><option>Farm stand</option><option>Donation</option><option>Spoilage</option><option>Farm use</option></select>
          <input type="number" aria-label="Amount in ${esc(s.unit)}" placeholder="${esc(s.unit)}" min="0.001" max="${s.free/1000}" step="any" required>
          <button type="submit">Record</button></form></details>`:''}</div>`).join('') || '<p>No marketable harvest recorded yet.</p>'}</div>`;
    }
    function paint() {
      const errorBar = `<div class="fo-warn" role="status">${esc(error)}</div>`;
      if (!data) {
        host.innerHTML = errorBar+button('refresh','Refresh orders');
        return;
      }
      const orders = list();
      const o = active();
      const count = state => data.orders.filter(x => x.state===state).length;
      const tabs = [['work','Open'],['picks','Pick list'],['packlist','Pack list'],['books','Invoices'],['all','All orders'],['stock','Harvest']];
      const nav = tabs.map(([k,t]) => button(k,t,`aria-pressed="${filter===k}"`)).join('');
      const rows = orders.map(x => `<button data-go="choose" data-key="${x.key}" aria-pressed="${selected===x.key}">
        <div class="fo-row"><b>${esc(x.name)}</b><b>${cash(total(x))}</b></div><small>${date(x.day)} · ${summary(x)}</small></button>`).join('');
      host.innerHTML = `<div class="fo-row fo-top"><div><h2>Restaurant orders</h2>
        <small>${count('pending')} to review · ${count('reserved')} to pack · ${data.orders.filter(x => x.invoice?.state==='created').length} invoiced</small></div>
        ${button('refresh','Refresh')}</div><div class="fo-tabs">${nav}</div>${errorBar}
        ${data.mode==='off'?'<p>Connect QuickBooks before final approval. Reservations still work.</p>':data.mode==='sandbox'?'<p>QuickBooks sandbox</p>':''}
        ${filter==='picks'?pickList():filter==='stock'?supply():filter==='packlist'?packingList():`<div class="fo-grid"><div class="fo-list">${rows}</div>${review(o)}</div>`}`;
      if (selected) {
        const chosen = host.querySelector('.fo-list [aria-pressed="true"]');
        if (chosen?.parentElement) chosen.parentElement.scrollLeft = chosen.offsetLeft - chosen.parentElement.offsetLeft;
      }
      if (o?.state==='pending' && $('[data-offer]')) offersFor(o);
      if (o?.state==='reserved' && !['picks','stock','packlist'].includes(filter) && !confirm) updatePack();
    }
    function packed() {
      return [...host.querySelectorAll('[data-pack]')].map((input,i) => ({
        amount:Math.round(input.valueAsNumber*1000),loss:$(`[data-loss="${i}"]`).checked
      }));
    }
    function updatePack() {
      let amount = 0;
      const o = active();
      let valid = true;
      const quantities = packed();
      const free = new Map();
      o.lines.forEach((l,i) => {
        const field = $(`[data-pack="${i}"]`);
        const q = quantities[i];
        $(`#fo-left-${i}`).hidden = !(q.amount < holdOf(l));
        const n = line(l,q.amount);
        $(`#fo-value-${i}`).textContent = field.validity.valid ? cash(n) : '—';
        amount += n;
        const s = stock(o,l);
        free.set(s,(free.get(s) ?? s?.free ?? 0) + (q.loss ? 0 : holdOf(l)-q.amount));
        if (!field.validity.valid || (q.amount>0 && !n)) valid = false;
      });
      $('#fo-total').textContent = valid ? cash(amount) : '—';
      $('[data-go="pack"]').disabled = !valid ||
        o.lines.some((l,i)=>!$(`[data-checked="${i}"]`).checked) || amount<=0 || data.mode==='off' || [...free.values()].some(n => n<0);
    }
    async function run(input) {
      if (busy) return;
      clearTimeout(timer);
      busy = true;
      host.inert = true;
      error = '';
      confirm = '';
      try {
        data = await call({...input,revision:data?.revision});
        if (['approve','pack','retry'].includes(input.action)) filter = 'books';
        if (input.action==='decline') filter = 'all';
        if (!list().some(x => x.key===selected)) selected = list()[0]?.key;
        if (active()?.invoice && ['queued','posting'].includes(active().invoice.state) && input.action!=='list') {
          timer = setTimeout(() => {
            if (host.isConnected && filter==='books' && active()?.invoice) run({action:'list'});
          },2500);
        }
      } catch (e) {
        error = e.message || 'Refresh to check this order.';
        data = null;
      } finally {
        busy = false;
        host.inert = false;
        paint();
      }
    }
    host.oninput = e => {
      if (e.target.matches('[data-offer]')) offersFor(active());
      if (e.target.matches('[data-pack]')) $(`[data-checked="${e.target.dataset.pack}"]`).checked = false;
      if (e.target.matches('[data-pack],[data-loss],[data-checked]')) updatePack();
    };
    host.onsubmit = e => {
      e.preventDefault();
      const form = e.target;
      if (busy || !data) return;
      if (form.dataset.pick!=null) {
        const entry = forms[+form.dataset.pick];
        const select = form.querySelector('select');
        const choice = select.value==='' ? null : entry?.options[+select.value];
        const [good,culls] = [...form.querySelectorAll('input')].map(x=>x.valueAsNumber);
        const status = form.querySelector('[role="status"]');
        if (!choice || !source || !visible(source.app) || source.app.linkService().base!==source.base ||
            !source.app.sync()?.chefBase?.()) {
          status.textContent = 'Select a planting and finish syncing before recording a pick.';
          return;
        }
        if (!savePick(source.app,source.F,entry.g,choice,good,culls,entry.id,localDay())) {
          status.textContent = 'Harvest not saved. Check the planting and quantities.';
          return;
        }
        data = null;
        forms = [];
        error = 'Harvest saved. Once Cloud sync finishes, refresh orders to check coverage.';
        paint();
        return;
      }
      const {row,unit,week} = data.stock[+form.dataset.stock];
      run({action:'other',row,unit,week,amount:Math.round(form.querySelector('input').valueAsNumber*1000),reason:form.querySelector('select').value});
    };
    host.onclick = e => {
      const b = e.target.closest('[data-go]');
      if (!b || b.disabled || busy) return;
      const k = b.dataset.go;
      if (k==='share') return suggest(active());
      if (k==='refresh') return run({action:'list'});
      if (k==='fromPack') filter = 'work';
      if (k==='choose' || k==='fromPack') selected = b.dataset.key;
      if (['work','picks','packlist','books','all','stock'].includes(k)) {
        filter = k;
        selected = list()[0]?.key;
      }
      if (k==='yes' || ['reserve','pack','retry'].includes(k)) {
        const o = active();
        const action = k==='yes' ? confirm : k;
        const amounts=action==='reserve'?offersFor(o):undefined;
        if (action==='reserve' && !amounts) return;
        return run({action,amounts,key:o.key,buyer:o.buyer,year:o.season,packed:action==='pack'?packed():undefined});
      }
      confirm = ['approve','decline'].includes(k) ? k : '';
      paint();
    };
    host.innerHTML = '<p role="status">Checking restaurant orders…</p>';
    return run({action:'list'});
  }
  const api = {visible,open,mount,harvestOf,pickTotals,pickSources,savePick,shareAvailable};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFOrders = api;
})(globalThis);
