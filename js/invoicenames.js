/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Invoice names: how each crop reads on a kitchen's invoice, seen on an invoice before QuickBooks gets an item for it. The order service
   (worker/orders/items.mjs) keeps the typed names, makes the items a few at a time and says what QuickBooks calls them now. A page of Orders,
   beside Invoices. An item can't be taken back out of QuickBooks, so nothing is made without one press that says how many. */
(function(root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const links = () => node ? require('./cheflinks.js') : root.LRFChefLinks;
  const KINDS = [['veg','Vegetables'],['micro','Microgreens'],['flower','Flowers']];
  const BATCH = 5;
  const low = s => String(s || '').trim().toLowerCase();
  // A bracket that says how a crop is grown or bred is a note to the grower. Any other names the crop itself.
  const GROWING = /trellis|vining|bush type|indeterminate|determinate|perennial|bulb|single.?stem|storage|field|tunnel|greenhouse|spring|summer|fall|winter/i;
  const MANY = [[/(tomato|potato|radish)$/i,'$1es'],[/(berr|cherr)y$/i,'$1ies'],[/(cucumber|pepper|onion|leek|shallot|scallion|bean|pea|beet|carrot|turnip|parsnip|melon|pumpkin|sunflower|dahlia|zinnia|anemone|snapdragon|tulip|freesia)$/i,'$1s']];
  const many = name => {
    const rule = MANY.find(([word])=>word.test(name));
    return rule ? name.replace(rule[0],rule[1]) : name;
  };

  /** The name a crop would have on an invoice: the plan's own, without a note in brackets. keep: with the bracket's word before it. */
  const suggest = (...of) => reads(...of).replace(/[:\s]+/g,' ').trim();   // as the order service keeps a name
  function reads(planner,kind,thing = '',keep = false) {
    const known = links()?.nameOf(planner) ?? planner;
    if (known !== planner && !thing) return known;
    const note = /\(([^)]*)\)/.exec(planner)?.[1] || '';
    let name = planner.replace(/\([^)]*\)/g,' ').replace(/:/g,' ').replace(/\s+/g,' ').trim() || planner.replace(/[:()]/g,' ').trim();
    if (kind==='micro') return 'Micro '+name.replace(/^micro\s*[·-]?\s*/i,'').toLowerCase();
    if (keep && note && !GROWING.test(note)) name = note+' '+name[0].toLowerCase()+name.slice(1);
    return thing ? name+' '+thing.toLowerCase() : many(name);
  }

  /**
   * Every crop and unit sold, as the invoice would name it. rows: [{ sku, kind, planner, thing }] from the plan; names: what the order service said.
   * short: its name in the plan has a note in brackets, so it is worth a look. look: nobody has said yet that this very name reads right. made: its item, and `now` where QuickBooks calls it something else.
   * why: what keeps it from being made, in one line; use: the item in QuickBooks that has its name already.
   */
  function list(rows,names,refused = {}) {
    const {saved = {},right = {},made = {},taken = []} = names, unit = sku => sku.split('|')[1];
    const first = rows.map(r=>({...r,unit:unit(r.sku),name:suggest(r.planner,r.kind,r.thing)}));
    // Two crops never read the same, even by different units: a kitchen would take them for one.
    const cropOf = c => c.sku.split('|')[0], clash = first.map(c=>first.some(x=>cropOf(x)!==cropOf(c) && low(x.name)===low(c.name)));
    const crops = first.map((c,i)=>({...c,name:saved[c.sku] ?? (clash[i] ? suggest(c.planner,c.kind,c.thing,true) : c.name),short:/\(/.test(c.planner),made:made[c.sku] || null}));
    // Made in an earlier season, and no longer in the plan: its name in QuickBooks is taken all the same.
    for (const [sku,m] of Object.entries(made)) if (!rows.some(r=>r.sku===sku)) crops.push({sku,kind:m.kind || 'veg',planner:'',unit:unit(sku),name:'',short:false,made:m,gone:true});
    for (const c of crops) c.look = c.short && !c.made && saved[c.sku]==null && right[c.sku]!==c.name;
    for (const c of crops) c.full = c.made ? c.made.now ?? c.made.name : `${c.name} (${c.unit})`;
    for (const c of crops) {
      if (c.made) continue;
      const twin = crops.find(x=>x!==c && low(x.full)===low(c.full)), theirs = taken.find(t=>low(t.name)===low(c.full));
      if (twin) c.why = `${twin.planner || 'An item from another season'} has this name too.`;
      else if (theirs) Object.assign(c,{why:'QuickBooks already has an item with this name.',...(['Category','Group'].includes(theirs.type) ? {} : {use:theirs.id})});
      else if (refused[c.sku]) c.why = refused[c.sku];
    }
    return crops;
  }
  /** What the Invoices page says of the names: none where every crop has its item. */
  function waiting(crops) {
    const bare = crops.filter(c=>!c.made), made = crops.length-bare.length, moved = crops.filter(c=>c.made?.now).length, look = bare.filter(c=>c.look).length, s = n => n===1 ? '' : 's';
    if (!crops.length) return null;
    if (!made) return {title:'New Invoices Can Name Each Crop',note:look ? `${look} of ${bare.length} names need a look first` : `${bare.length} name${s(bare.length)} to check`};
    if (bare.length) return {title:bare.length<=made ? `${bare.length} New Crop${s(bare.length)} Ha${bare.length===1?'s':'ve'} No Item Yet` : `${bare.length} Crops Have No Item Yet`,note:'Invoice names'};
    return moved ? {title:`${moved} Name${s(moved)} Changed In QuickBooks`,note:'Invoice names'} : null;
  }
  /** An order to show the names on: the newest with the most crops the plan knows. lineOf(line) gives a line's key, or ''. */
  function example(orders,lineOf) {
    const score = o => o.state==='declined' ? 0 : new Set(o.lines.map(lineOf).filter(Boolean)).size;
    return orders.reduce((best,o)=>{
      const n = score(o);
      return n && (!best || n>best.n || n===best.n && o.day>best.o.day) ? {n,o} : best;
    },null)?.o || null;
  }

  /**
   * The page. kit: { rows() from the plan, example(crops) an order as { name, lines: [{ sku, kind, name, variety, unit, amount, cents }] }, ask(input) the
   * order service's answer (quiet: null where the orders would have to be read again first), can() does the service know names, farm(), line(l,amount) in cents, cash(cents), books() opens QuickBooks, head() draws the
   * page's head again }.
   */
  function page(kit) {
    const P = root.LRFParts, h = root.LRFUI.h;
    const at = {side:'new',all:false,open:'',where:'',text:'',run:null,stopped:'',unsure:false,error:'',busy:false};
    let names = null, refused = {}, host = null, crops = [], looked = 0;
    const kindName = k => names?.general?.[k] || KINDS.find(([id])=>id===k)[1];
    const shut = {open:'',where:'',text:'',error:''};
    const phone = () => P.onPhone(), bare = () => crops.filter(c=>!c.made), some = (n,word) => `${n} ${word}${n===1?'':'s'}`;
    const stage = () => at.run ? 'making' : at.stopped && bare().length ? 'stopped' : crops.some(c=>c.made) && bare().length*2<=crops.length ? 'settled' : 'first';
    const fault = (e,words) => e.name==='TimeoutError' ? 'No answer came in time.' : e.message || words;
    const work = () => (crops = names ? list(kit.rows(),names,refused) : []);

    /** Reads the names again. quiet: only where a look is worth asking for, and nothing is said when it fails. */
    async function look(quiet) {
      if (at.run || at.busy || !kit.can() || quiet && Date.now()-looked<300000) return;
      looked = Date.now();
      try {
        const got = await kit.ask({action:'names'},quiet);
        if (!got) {
          looked = 0;
          return;
        }
        names = got;
        Object.assign(at,{error:'',unsure:false});
      } catch (e) {
        if (quiet) return;
        at.error = fault(e,'The names could not be read. Try again.');
      }
      draw();
      return true;
    }
    async function press(input,after) {
      if (at.busy || at.run) return;
      at.busy = true;
      if (host) host.inert = true;
      try {
        names = {...names,...await kit.ask({company:names.company,...input})};
        after?.();
        at.error = '';
      } catch (e) {
        at.error = fault(e,'That was not saved. Try again.');
        // Refused because a name moved on another device or in QuickBooks: the page shows it as it is now.
        names = await kit.ask({action:'names'}).catch(()=>names);
      } finally {
        at.busy = false;
        if (host) host.inert = false;
        draw();
      }
    }
    async function run() {
      if (at.run || at.busy) return;
      refused = {};
      work();
      const all = bare().filter(c=>!c.why);
      let left = all;
      Object.assign(at,shut,{stopped:'',unsure:false,all:false,run:{done:0,of:all.length}});
      draw();
      try {
        while (left.length) {
          const now = left.slice(0,BATCH);
          const got = await kit.ask({action:'names-make',company:names.company,items:now.map(c=>({sku:c.sku,kind:c.kind,name:c.name}))});
          names = got;
          Object.assign(refused,got.refused);
          left = left.filter(c=>!got.made[c.sku] && !refused[c.sku]);
          at.run.done = all.length-left.length;
          if (got.stopped || now.every(c=>left.includes(c))) {
            at.stopped = got.stopped || 'QuickBooks stopped answering.';
            break;
          }
          draw();
        }
      } catch (e) {
        at.stopped = fault(e,'QuickBooks stopped answering.');
      }
      // Items may have been made whose answer was lost, so they are counted again before the page says how many there are.
      if (at.stopped) {
        try {
          names = await kit.ask({action:'names'});
          at.unsure = names.state !== 'ready';
        } catch {
          at.unsure = true;
        }
      }
      at.run = null;
      if (!at.stopped && Object.keys(refused).length) at.stopped = 'QuickBooks did not take every name.';
      draw();
    }

    const set = change => {
      Object.assign(at,change);
      draw();
    };
    const pic = c => P.tile({cropId:c.sku.split('|')[0],label:c.name || c.full});
    const canType = () => kit.can() && !!names && !at.run;

    /* A name typed over where it stands. The invoice beside it follows letter by letter. */
    function typing(c) {
      const id = 'np-cn-why', why = h('small.np-cn-why',{id,role:'status'},at.error);
      const save = P.key('Save',()=>keep(),{look:'go'});
      const box = h('input',{value:at.text,maxlength:Math.max(1,97-c.unit.length),'aria-label':`${c.planner} on the invoice`,'aria-describedby':id,enterkeyhint:'done'});
      const keep = () => {
        if (save.disabled) return;
        const name = box.value.trim();
        delete refused[c.sku];
        press({action:'names-save',sku:c.sku,name},()=>Object.assign(at,shut));
      };
      const judge = () => {
        const name = box.value.trim(), same = crops.find(x=>x!==c && low(x.full)===low(`${name} (${c.unit})`)) || (names.taken || []).find(t=>low(t.name)===low(`${name} (${c.unit})`));
        save.disabled = !name || !!same;
        return same ? same.sku ? `${same.planner || 'An item from another season'} already has this name.` : 'QuickBooks already has an item with this name.' : '';
      };
      if (!at.error) why.textContent = judge();
      box.addEventListener('input',()=>{
        // QuickBooks reads a colon as a sub-item.
        if (box.value.includes(':')) box.value = box.value.replaceAll(':','');
        at.text = box.value;
        why.textContent = judge();
        for (const e of host.querySelectorAll('[data-says]')) if (e.dataset.says===c.sku) e.textContent = `${box.value.trim() || '…'} (${c.unit})`;
      });
      box.addEventListener('keydown',e=>{
        if (e.key==='Enter') {
          e.preventDefault();
          keep();
        }
        if (e.key==='Escape') {
          e.stopPropagation();
          set(shut);
        }
      });
      return h('div.np-cn-typing',h('label',box,h('span',`(${c.unit})`)),save,why);
    }
    const says = c => at.open===c.sku ? `${at.text.trim() || '…'} (${c.unit})` : c.full;
    const start = (c,where) => () => set({...shut,open:c.sku,where,text:c.name});

    /* The invoice as a kitchen reads it. old: under the general items, as an invoice reads without an item for each crop. brief: its names alone, to stand
       line by line beside the other. */
    function paper(old,still,brief) {
      const order = kit.example(crops), lines = order.lines;
      return h('section.np-cn-paper',{'data-old':String(!!old),'data-brief':String(!!brief),'aria-label':old ? 'An invoice today' : 'An invoice from now on'},
        h('header',h('b',{'data-own':true},kit.farm()),order.name && !brief ? h('span',h('span',{'data-own':true},order.name),h('small',order.day)) : null),
        h('div.np-cn-ln.np-cn-cols',h('span','Item'),brief ? null : [h('span','Qty'),h('span','Rate'),h('span','Amount')]),
        lines.map((l,i)=>{
          const c = crops.find(x=>x.sku===l.sku), amount = l.amount;
          if (!old && c && at.open===c.sku && at.where===i) return h('div.np-cn-ln',{'data-here':'true'},typing(c));
          const plain = !c || old && !c.made;
          const name = plain ? h('b',kindName(l.kind)) : still || c.made || !canType() ? h('b',{'data-says':c.sku},says(c)) :
            h('button.np-cn-name',{type:'button',onclick:start(c,i),'aria-label':`Change ${c.full}`},h('b',{'data-says':c.sku},says(c)),P.icon('pen'));
          return h('div.np-cn-ln',{'data-on':String(!plain && (at.open===c.sku || !!c.made?.now))},h('span',name,plain ? h('small',[l.name,l.variety,l.unit].filter(Boolean).join(' · ')) : l.variety ? h('small',l.variety) : null),
            brief ? null : [h('span',String(amount/1000)),h('span',(l.cents/100).toFixed(2)),h('span',kit.cash(kit.line(l,amount)))]);
        }),
        brief ? null : h('footer',h('b','Total'),h('strong',kit.cash(lines.reduce((n,l)=>n+kit.line(l,l.amount),0)))));
    }
    /* Says that a name reads right as it stands, on every device. It still follows the plan, and is asked about again if it changes there. */
    const right = c => c.look ? h('button.np-cn-right',{type:'button','aria-label':`${c.full} reads right`,title:'Reads right',onclick:async()=>{
      await press({action:'names-right',sku:c.sku,name:c.name});
      host?.querySelector('button.np-cn-right')?.focus({preventScroll:true});
    }},h('i',P.icon('tick'))) :
      h('span.np-cn-right',{'data-done':'true',role:'img','aria-label':'Looked at'},h('i',P.icon('tick')));
    /* A crop's name in a list, to be typed over; what stops it is said under it. */
    function row(c) {
      if (at.open===c.sku && at.where==='row') return h('div.np-cn-row',{'data-open':'true'},pic(c),typing(c));
      const words = h('span',h('b',{'data-says':c.sku},says(c)),c.why ? h('small.np-cn-why',c.why) : c.short ? h('small',{'data-own':true},c.planner) : null);
      const line = canType() ? h('button.np-cn-row',{type:'button',onclick:start(c,'row'),'aria-label':`Change ${c.full}`},pic(c),words,P.icon('pen')) : h('div.np-cn-row',pic(c),words);
      return c.use && canType() ? h('div.np-cn-taken',line,P.key('Use That Item',()=>press({action:'names-use',sku:c.sku,id:c.use,kind:c.kind}))) : c.short && canType() ? h('div.np-cn-line',line,right(c)) : line;
    }
    const still = c => h('div.np-cn-row',pic(c),h('span',h('b',c.full)));
    const groups = (some,one) => h('div.np-cn-groups',KINDS.map(([k,title])=>{
      const mine = some.filter(c=>c.kind===k).sort((a,b)=>a.full.localeCompare(b.full));
      return mine.length ? h('section',h('h3',title,h('small',String(mine.length))),h('div',mine.map(one))) : null;
    }));
    const card = (title,...body) => h('section.np-cn-card',h('h2',title),body);

    /* What has to be done in QuickBooks or on this page before anything can be made, in one line and the key that leads to it. */
    function gate() {
      if (!kit.can()) return ['The order service needs its own update before it can keep these names or make items. Until then invoices read as they do today.'];
      if (!names) return at.error ? [at.error,'Try Again',()=>look()] : null;
      const go = {off:['Connect QuickBooks before the items are made.','Connect QuickBooks'],confirm:['Say which company is yours before the items are made.','Open QuickBooks'],signin:['QuickBooks needs you to sign in again.','Open QuickBooks']}[names.state];
      if (go) return [...go,()=>kit.books()];
      if (names.state==='quiet') return ['QuickBooks is not answering. The names can be checked meanwhile.','Try Again',()=>look()];
      const kind = KINDS.find(([k])=>bare().some(c=>c.kind===k) && !names.general?.[k]);
      if (kind) return [`Choose what ${kind[1]} bill under first. Their account and tax come from that item.`,'Open QuickBooks',()=>kit.books()];
      return null;
    }
    /** The names that stop the making until they are settled. */
    const stuck = () => bare().filter(c=>c.why && !refused[c.sku]).length;
    const held = () => at.unsure || !!gate() || stuck()>0 || !bare().some(c=>!c.why || refused[c.sku]);
    /** The page's one key, or how far the making is. */
    function key() {
      const big = phone(), n = bare().length, s = stage();
      if (at.run) return h('div.np-cn-made',{role:'status'},h('span',`Making ${at.run.done} of ${at.run.of}`),h('i',{style:{width:`${at.run.done/at.run.of*100}%`}}));
      if (!n || !names) return null;
      const more = {look:'go',big,shut:held()}, first = !big && !gate() && stuck();
      const go = s==='stopped' ? P.key(n===1 ? 'Make The Last One' : `Make The Other ${n}`,()=>run(),more) : P.key(`Make ${some(n,'Item')}${big && s==='first'?'':' In QuickBooks'}`,()=>ask(),more);
      return first ? [h('small.np-cn-first',`Settle ${some(first,'name')} first`),go] : go;
    }
    /* Asked once, because QuickBooks puts an item away and never takes it out. */
    function ask() {
      const todo = bare().filter(c=>!c.why), was = document.activeElement;
      const close = () => {
        box.close();
        box.remove();
        if (was?.isConnected) was.focus();
      };
      const start = () => {
        close();
        run();
      };
      const box = P.sheet(`Make ${some(todo.length,'Item')} In QuickBooks?`,{close},
        h('div.np-cn-ask',KINDS.map(([k])=>[k,todo.filter(c=>c.kind===k).length]).filter(([,n])=>n).map(([k,n])=>h('div',h('b',String(n)),h('span',`Same account and tax as ${kindName(k)}`)))),
        names.mode==='sandbox' ? h('p','They are made in Intuit’s practice company. Nothing there is real.') : h('p','Invoices already made stay as they are.'),
        names.mode==='sandbox' ? null : [h('p','If someone else works in these books, tell them first.'),
          // The SKU is the planner's own key for the crop, and means nothing to a kitchen.
          h('p','If your invoice form has a SKU column, turn it off in QuickBooks first.')],
        h('footer',h('span'),P.key('Not Yet',close,{look:'quiet'}),P.key(`Make ${some(todo.length,'Item')}`,start,{look:'go'})));
      box.classList.add('np-cn-dialog');
      document.body.append(box);
      box.showModal();
    }

    function body() {
      const wide = !phone(), s = stage(), wait = gate(), late = (words,...more) => h('div.np-cn-late',{role:'status'},h('p',words),more);
      const told = wait && !at.run ? late(wait[0],wait[1] ? P.key(wait[1],wait[2],{look:'white'}) : null) : at.stopped && bare().length ? at.unsure ? late(`${at.stopped} Some items may have been made. Look again before making more.`,P.key('Look Again',()=>look(),{look:'white'})) :
        late(`${at.stopped} ${crops.length-bare().length} of ${crops.length} are made.`) :
        at.error && !at.open ? late(at.error) : null;
      if (!crops.length) return [told || late(names || !kit.can() ? 'The plan has no crop for sale yet.' : 'Looking at the names…')];
      if (s==='settled') {
        const fresh = bare(), moved = crops.filter(c=>c.made?.now), made = crops.filter(c=>c.made), general = [...new Set(fresh.map(c=>kindName(c.kind)))].join(' or ');
        return [told,h('div.np-cn-col',wide ? h('h2','New Invoices') : null,paper(false,false)),h('div.np-cn-side',
          fresh.length ? card(some(fresh.length,'New Crop'),h('p',`Billed as ${general} until ${fresh.length===1?'it is':'they are'} made.`),h('div.np-cn-rows',fresh.map(row))) : null,
          moved.length ? card(`${some(moved.length,'Name')} Changed In QuickBooks`,moved.map(c=>h('div.np-cn-differs',pic(c),h('span',h('b',c.made.now),h('small',`${c.made.name} in the planner`)),
            h('div',P.key('Keep It',()=>press({action:'names-keep',sku:c.sku,now:c.made.now}),{label:`Keep ${c.made.now}`}),// A name is written over only in the practice company, until it is known there what that does to invoices already made.
              names.mode==='sandbox' ? P.key('Put Back',()=>press({action:'names-back',sku:c.sku,now:c.made.now}),{label:`Put back ${c.made.name}`}) : null)))) : null,
          card(`${some(made.length,'Name')} In QuickBooks`,groups(made,still)))];
      }
      const look1 = bare().filter(c=>c.why || c.short).sort((a,b)=>!!b.why-!!a.why), left = look1.filter(c=>c.why || c.look).length, all = at.all || !look1.length, busy = !!at.run;
      const list1 = h('section.np-cn-card',h('div.np-cn-over',h('h2',all ? `All ${crops.length} Names` : left ? `${some(left,'Name')} To Look At` : 'Every Name Looked At'),
        busy || !look1.length ? null : h('button.np-cn-more',{type:'button',onclick:()=>set({...shut,all:!at.all})},at.all ? `Only The ${look1.length}` : `See All ${crops.length}`)),
        all || busy || !left ? null : h('p',wide ? 'Tick a name that reads right, or press it to change it. Its name in the plan stands under it.' : 'Tick a name that reads right, or press it to change it.'),
        all ? groups(crops,c=>c.made ? still(c) : row(c)) : h('div.np-cn-rows',look1.map(row)));
      return [told,wide && !all ? h('div.np-cn-col',h('h2','Today'),paper(true,false,true)) : null,
        h('div.np-cn-col',wide ? h('h2','From Now On') : P.segment('Which invoice',[['old','Today'],['new','From Now On']],at.side,side=>set({...shut,side})),paper(!wide && at.side==='old',busy)),list1];
    }
    function draw() {
      if (!host?.isConnected) return;
      if (!kit.can() && !names) names = {state:'',saved:{},made:{},taken:[],general:{}};
      work();
      // A stop is over once nothing is left to make: a crop added later is asked about like any other.
      if (!at.run && !at.unsure && names && !bare().length) at.stopped = '';
      const main = phone() ? key() : null, stops = stuck(), count = bare().filter(c=>c.why || c.look).length;
      Object.assign(host.dataset,{stage:stage(),all:String(at.all || !bare().some(c=>c.why || c.short)),asked:String(crops.some(c=>c.made?.now) || bare().length>0)});
      host.replaceChildren(h('div.np-cn-body',body()),...(main ? [h('div.np-cn-bar',stage()==='first' && !at.all && count ? P.key(stops ? `Settle ${some(stops,'Name')}` : `${count} To Look At`,()=>host.querySelector('.np-cn-body > .np-cn-card').scrollIntoView({behavior:root.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}),{big:true}) : null,main)] : []));
      const box = host.querySelector('.np-cn-typing input');
      if (box) {
        box.focus({preventScroll:true});
        box.setSelectionRange(box.value.length,box.value.length);
      }
      kit.head();
    }
    return {
      /** Draws the page into el, and reads the names the first time or after `again`. */
      show(el,again) {
        host = el;
        draw();
        if (!at.run && !at.open && (again || !names)) look();
      },
      look,key,
      /** What the Invoices page says of the names, or null. made: the keys the service says have an item. */
      waiting(made) {
        const told = names || {saved:{},made:Object.fromEntries(made.map(sku=>[sku,{name:sku}])),taken:[]};
        return waiting(list(kit.rows(),told));
      }
    };
  }
  const api = {suggest,list,waiting,example,page};
  if (node) module.exports = api;
  else root.LRFInvoiceNames = api;
})(typeof window === 'object' ? window : globalThis);
