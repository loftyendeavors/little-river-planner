// Copyright (c) 2026 the owner of the Little River Farm Planner. All rights reserved. See LICENSE.
// The farm's orders page, drawn from the film (film-frames.png): Orders, Harvest sheet, Inventory. Every decision goes through book.js.
import { CROPS, PHOTOS, WEEK, act as decideIn, crop, fresh, load, onChange, save, view } from './book.js';
import THUMB from './thumbs.json';
let book,picked,S;
const data=()=>({book,picked});
const keep=()=>save(data());
function act(input,buyer){decideIn(data(),input,buyer)}
function start(d){
  ({book,picked}=d);
  const first=book.orders.find(o=>o.state==='pending')||book.orders[0];
  S={tab:'orders',sel:first.key,date:'',q:'',find:false,sheetDay:'2027-07-27',rev:{},pack:{},msg:'',undo:null,modal:null};
}
const esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const cash=c=>'$'+(c/100).toFixed(2);
const u=(n,unit)=>+(n/1000).toFixed(3)+' '+(unit==='head'?(n===1000?'head':'heads'):unit);
const lineC=(l,n)=>Math.floor((l.cents*n+500)/1000);
const D=(d,o)=>new Date(d+'T12:00:00').toLocaleDateString('en-US',o);
const long=d=>D(d,{weekday:'short',month:'short',day:'numeric'});
const amt=l=>l.final??l.approved??l.requested;
const total=o=>o.state==='declined'?0:o.lines.reduce((s,l)=>s+lineC(l,amt(l)),0);
const I=(p)=>`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const ic={cal:I('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'),basket:I('<path d="M4 10h16l-1.6 9H5.6zM8 10l3-6M16 10l-3-6"/>'),box:I('<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M3 5h18v4H3zM10 13h4"/>'),plus:I('<path d="M12 5v14M5 12h14"/>'),search:I('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>'),check:I('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),doc:I('<path d="M7 3h7l4 4v14H7zM10 12h5M10 16h5"/>'),print:I('<path d="M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z"/>'),truck:I('<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>'),reset:I('<path d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4h4"/>')};
const pic=(id,k='')=>`<span class="pic ${k}" ${THUMB[id]?`style="background-image:url(${THUMB[id]})"`:''}><img alt="" src="${PHOTOS}/photos/${crop(id).photo}-640.jpg" onerror="this.remove()"></span>`;
const b=(go,t,c='',x='')=>`<button type="button" class="btn ${c}" data-go="${go}" ${x}>${t}</button>`;
const st=()=>Object.fromEntries(view(data()).stock.filter(s=>s.week===WEEK).map(s=>[s.row,s]));
// Stock this order can use: free, plus what the rules already hold for its delivery day.
const onHand=(o,l)=>{const s=st()[l.row];return s?Math.max(0,s.free)+(o.state==='reserved'?(s.byDay?.[o.day]?.stock||0):0):0};
const status=o=>o.state==='pending'?['Pending','late']:o.state==='reserved'?['Approved','amber']:o.state==='declined'?['Declined','off']:o.dispatchedAt?['Out for delivery','good']:['Ready','good'];
function rowBtn(o){
  if(o.state==='pending'){const r=S.rev[o.key]||{},n=Object.keys(r).length;return `<span class="tag late">Review${n?`<small>${n}/${o.lines.length}</small>`:''}</span>`}
  if(o.state==='reserved')return `<span class="tag">${ic.box}Pack</span>`;
  if(o.state==='declined')return '<span class="tag off">Declined</span>';
  return `<span class="tag good">${o.dispatchedAt?ic.truck+'Sent':ic.check+'Ready'}</span>`;
}
const orders=()=>book.orders.filter(o=>(!S.date||o.day===S.date)&&(!S.q||(o.name+' '+o.lines.map(l=>l.name).join(' ')).toLowerCase().includes(S.q.toLowerCase())))
  .sort((a,c)=>a.day.localeCompare(c.day)||({pending:0,reserved:1,final:2,declined:3}[a.state]-{pending:0,reserved:1,final:2,declined:3}[c.state])||a.name.localeCompare(c.name));
const days=()=>[...new Set(book.orders.map(o=>o.day))].sort();
function list(){
  const os=orders();
  return `<section class="card list"><div class="lh"><div><b>${os.length} order${os.length===1?'':'s'}</b><small>Est. ${cash(os.reduce((s,o)=>s+total(o),0))}</small></div>
   <select data-set="date" aria-label="Delivery date"><option value="">All dates</option>${days().map(d=>`<option value="${d}" ${S.date===d?'selected':''}>${long(d)}</option>`).join('')}</select>${b('find',ic.search+'Search','',`aria-expanded="${S.find}"`)}</div>
   ${S.find?`<input class="q" data-q type="search" placeholder="Kitchen or crop" aria-label="Search orders" value="${esc(S.q)}">`:''}
   ${os.map(o=>`<button type="button" class="or" data-go="pick" data-k="${o.key}" aria-pressed="${o.key===S.sel}"><span class="date"><small>${D(o.day,{month:'short'})}</small><b>${D(o.day,{day:'numeric'})}</b><small>${D(o.day,{weekday:'short'})}</small></span>
    <span class="who"><b>${esc(o.name)}</b><span class="pics">${o.lines.map(l=>pic(l.row,'s')).join('')}<small>${o.lines.length} items</small></span></span><span class="amt"><b>${cash(total(o))}</b>${rowBtn(o)}</span></button>`).join('')||'<p class="none">No orders match.</p>'}</section>`;
}
const prod=l=>`<div class="prod">${pic(l.row)}<span><b>${esc(l.name)}</b><small>${cash(l.cents)}/${l.unit}</small></span></div>`;
function head(o){const [t,c]=status(o);return `<header><div><h2>${esc(o.name)}</h2><p>${ic.cal}Delivery · ${long(o.day)}</p></div><div class="r"><span class="dot ${c}">${t}</span><small>${o.lines.length} items · Order ${o.key.slice(0,4).toUpperCase()}</small></div></header>`}
const WHY=['Short harvest','Below quality standards','Unavailable'];
function review(o){
  const r=S.rev[o.key]||={},done=o.lines.filter((l,i)=>r[i]).length,ok=o.lines.filter((l,i)=>r[i]==='approve'),left=o.lines.length-done;
  const sum=ok.reduce((s,l)=>s+lineC(l,l.requested),0);
  return `<section class="card det">${head(o)}<div class="g rv"><div class="th">Product</div><div class="th">Requested</div><div class="th">Availability</div><div class="th c">Decision</div><div class="th n">Amount</div>
  ${o.lines.map((l,i)=>{const h=onHand(o,l),need=Math.max(0,l.requested-h),d=r[i]&&r[i]!=='approve';return `<div class="ln ${d?'no':''}">${prod(l)}<div class="rq"><em>Requested </em>${u(l.requested,l.unit)}</div><div class="av">${need?`<b class="short">Harvest ${u(need,l.unit)}</b>`:`<b class="ok">Covered</b>`}<small>${u(h,l.unit)} on hand</small></div>
   <div class="dc">${b('yes',r[i]==='approve'?'Approved':'Approve',r[i]==='approve'?'yes on':'yes',`data-i="${i}" aria-pressed="${r[i]==='approve'}" aria-label="Approve ${l.name}"`)}${b('no',d?'Denied':'Deny',d?'no on':'no',`data-i="${i}" aria-pressed="${!!d}" aria-label="Deny ${l.name}"`)}</div><div class="n am">${d?'<s>'+cash(lineC(l,l.requested))+'</s>':cash(lineC(l,l.requested))}</div>
   ${d?`<label class="why">The chef will see <select data-why="${i}">${WHY.map(w=>`<option ${r[i]===w?'selected':''}>${w}</option>`).join('')}</select></label>`:''}</div>`}).join('')}</div>
  <footer><p><b>${ok.length} approved · ${done-ok.length} denied · ${left} left</b></p><div class="ft"><div class="tot"><small>Approved total</small><b>${cash(sum)}</b></div>${left?b('rest','Approve rest','big'):''}${b('confirm',!left&&!ok.length?'Decline order':'Confirm order','big main grow',left?'disabled':'')}</div></footer></section>`;
}
function packing(o){
  const e=S.pack[o.key]||=o.lines.map(l=>({n:l.approved,done:!l.approved}));
  const live=o.lines.map((l,i)=>i).filter(i=>o.lines[i].approved),n=live.filter(i=>e[i].done).length;
  const short=live.filter(i=>e[i].n>onHand(o,o.lines[i])),sum=live.reduce((s,i)=>s+lineC(o.lines[i],e[i].n),0);
  return `<section class="card det">${head(o)}<div class="pr"><div><b>${n} of ${live.length} packed</b><i><u style="width:${live.length?n/live.length*100:0}%"></u></i></div>${b('all','Mark all packed','big',short.length||n===live.length?'disabled':'')}</div>
  <div class="g pk"><div class="th">Product</div><div class="th">Requested</div><div class="th">Packed</div><div class="th n">Amount</div>
  ${o.lines.map((l,i)=>{if(!l.approved)return `<div class="ln no">${prod(l)}<div class="rq">${u(l.requested,l.unit)}</div><div class="av"><b>Denied</b><small>${esc(l.reservationReason||'')}</small></div><div class="n am">$0.00</div></div>`;const h=onHand(o,l),bad=e[i].n>h;
   return `<div class="ln">${prod(l)}<div class="rq"><em>Requested </em>${u(l.approved,l.unit)}<small class="${bad?'short':'ok'}">${u(h,l.unit)} on hand</small></div><div class="pc"><div class="step">${b('less','−','',`data-i="${i}" aria-label="Less ${l.name}" ${e[i].n<=0?'disabled':''}`)}<label><input data-n="${i}" inputmode="decimal" aria-label="Packed ${l.name}" value="${e[i].n/1000}"><span>${l.unit==='head'?'heads':l.unit}</span></label>${b('more','+','',`data-i="${i}" aria-label="More ${l.name}" ${e[i].n>=l.approved?'disabled':''}`)}</div>
   ${bad?b('harvest',ic.plus+'Harvest '+u(e[i].n-h,l.unit),'tick short',`data-c="${l.row}" data-a="${(e[i].n-h)/1000}"`):b('tick',(e[i].done?ic.check:'<i class="sq"></i>')+'Packed',e[i].done?'tick on':'tick',`data-i="${i}" aria-pressed="${e[i].done}"`)}</div><div class="n am">${cash(lineC(l,e[i].n))}</div></div>`}).join('')}</div>
  <footer><div class="ft"><div class="tot"><small>Packed total</small><b>${cash(sum)}</b></div>${b('decline','Decline','big quiet red')}${b('finish','Finish packing','big main grow',n<live.length||short.length||!sum?'disabled':'')}</div></footer></section>`;
}
function ready(o){
  const next=orders().find(x=>x.state==='reserved')||book.orders.find(x=>x.state==='reserved'),off=o.state==='declined';
  return `<section class="card det">${head(o)}<div class="g rd"><div class="th">Product</div><div class="th">Requested</div><div class="th">${off?'Reason':'Packed'}</div><div class="th n">Amount</div>
  ${o.lines.map(l=>`<div class="ln ${off||!l.final?'no':''}">${prod(l)}<div class="rq"><em>Requested </em>${u(l.requested,l.unit)}</div><div class="rq ${l.final<l.requested?'diff':''}">${off?esc(l.declineReason||'Declined'):l.final?`<em>Packed </em>${u(l.final,l.unit)}`:'Not sent'}</div><div class="n am">${off?'$0.00':cash(lineC(l,l.final))}</div></div>`).join('')}</div>
  <div class="final"><b>${off?'No charge':'Final total'}</b><b>${cash(total(o))}</b></div>
  ${off?'':`<div class="inv"><div><b>Invoice</b><small>Waiting for QuickBooks to be connected</small></div>${b('x',ic.doc+'View QuickBooks PDF','big','disabled')}${b('x','Send invoice','big','disabled')}</div>
  <footer><div class="ft">${o.dispatchedAt?`<span class="dot good">Left the farm</span>`:b('go',ic.truck+'Start delivery','big main grow')}${next?b('pick','Pack '+esc(next.name)+' next','big',`data-k="${next.key}"`):''}</div></footer>`}</section>`;
}
function ordersTab(){const o=book.orders.find(x=>x.key===S.sel);return `<div class="two">${list()}${!o?'':o.state==='pending'?review(o):o.state==='reserved'?packing(o):ready(o)}</div>`}
function sheetTab(){
  const os=book.orders.filter(o=>o.day===S.sheetDay&&['reserved','final'].includes(o.state)).sort((a,c)=>a.name.localeCompare(c.name)),wait=book.orders.filter(o=>o.day===S.sheetDay&&o.state==='pending').length;
  const qty=(o,c)=>o.lines.filter(l=>l.row===c.id).reduce((s,l)=>s+(l.final??l.approved),0);
  const rows=CROPS.map(c=>({c,q:os.map(o=>qty(o,c))})).map(r=>({...r,t:r.q.reduce((a,x)=>a+x,0)})).filter(r=>r.t).sort((a,c)=>a.c.name.localeCompare(c.c.name)),k=st();
  return `<div class="bar"><label>Delivery <select data-set="sheetDay">${days().map(d=>`<option value="${d}" ${d===S.sheetDay?'selected':''}>${long(d)}</option>`).join('')}</select></label>${b('print',ic.print+'Print','big')}</div>
  ${wait?`<p class="wait"><span class="dot late">${wait} order${wait>1?'s':''} still to review</span> Not counted here yet. ${b('review','Review now')}</p>`:''}
  ${rows.length?`<div class="card tb"><table><thead><tr><th>Crop</th><th class="t">Total</th><th class="hv">Still to pick</th>${os.map(o=>`<th>${esc(o.name)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>{const s=k[r.c.id],need=Math.min(r.t,Math.max(0,s?.byDay?.[S.sheetDay]?s.byDay[S.sheetDay].demand-s.byDay[S.sheetDay].stock:0));
   return `<tr><td>${pic(r.c.id)}<b>${r.c.name}</b></td><td class="t"><b>${u(r.t,r.c.unit)}</b></td><td class="hv">${need?b('harvest',ic.plus+u(need,r.c.unit),'short',`data-c="${r.c.id}" data-a="${need/1000}" aria-label="Record harvest of ${r.c.name}"`):`<span class="ok">${ic.check}Picked</span>`}</td>${r.q.map(q=>`<td>${q?u(q,r.c.unit):'<i>–</i>'}</td>`).join('')}</tr>`}).join('')}</tbody></table></div><div class="mid">${b('packday','Open approved orders','big')}</div>`:'<div class="card none">Nothing approved for this day yet.</div>'}`;
}
function invTab(){
  const k=st();
  return `<div class="bar"><b>Week of ${D(WEEK,{month:'short',day:'numeric'})}</b><span class="leg"><i class="a"></i>Sent<i class="p"></i>Promised<i class="f"></i>Free<i class="h"></i>Still to pick</span></div><div class="inv3">${CROPS.map(c=>{const s=k[c.id]||{picked:0,held:0,out:0,other:0,free:0,needed:0},need=s.needed||0,all=Math.max(1,s.picked+need),w=n=>`style="width:${Math.max(0,n)/all*100}%"`;
  return `<section class="card iv"><div class="ih">${pic(c.id,'l')}<div><h3>${c.name}</h3><small>${u(s.picked,c.unit)} picked</small></div><div class="big"><b class="${need?'short':''}">${need?u(need,c.unit):u(Math.max(0,s.free),c.unit)}</b><small>${need?'still to pick':'free to sell'}</small></div></div>
   <div class="meter" role="img" aria-label="${u(s.out,c.unit)} sent, ${u(s.held,c.unit)} promised, ${u(Math.max(0,s.free),c.unit)} free, ${u(need,c.unit)} to pick"><i class="a" ${w(s.out)}></i><i class="p" ${w(s.held)}></i><i class="o" ${w(s.other)}></i><i class="f" ${w(s.free)}></i><i class="h" ${w(need)}></i></div>
   <dl><div><dt>Sent</dt><dd>${u(s.out,c.unit)}</dd></div><div><dt>Promised</dt><dd>${u(s.held,c.unit)}</dd></div><div><dt>Other use</dt><dd>${u(s.other,c.unit)}</dd></div><div><dt>Free</dt><dd>${u(Math.max(0,s.free),c.unit)}</dd></div></dl>
   <div class="ft">${b('harvest',ic.plus+'Harvest','big '+(need?'main':'')+' grow',`data-c="${c.id}" data-a="${need/1000||c.step*4}"`)}${b('use','Other use','big',`data-c="${c.id}" ${s.free>0?'':'disabled'}`)}</div></section>`}).join('')}</div>`;
}
function modal(){
  const m=S.modal;if(!m)return '';const c=crop(m.c),use=m.kind==='use';
  return `<div class="veil" data-go="close"></div><section class="card dlg" role="dialog" aria-modal="true" aria-label="${use?'Other use':'Record harvest'}"><h2>${use?'Other use':'Record harvest'}</h2><div class="cs">${CROPS.map(x=>`<button type="button" class="cc" data-go="mc" data-c="${x.id}" aria-pressed="${x.id===m.c}">${pic(x.id,'l')}<small>${x.name}</small></button>`).join('')}</div>
  <div class="step xl">${b('mless','−','','aria-label="Less"')}<label><input data-m inputmode="decimal" aria-label="Amount" value="${m.n}"><span>${c.unit==='head'?'heads':c.unit}</span></label>${b('mmore','+','','aria-label="More"')}</div>
  ${use?`<div class="rs">${['Farm stand','Donation','Spoilage','Farm use'].map(x=>b('mr',x,m.r===x?'on':'',`data-r="${x}" aria-pressed="${m.r===x}"`)).join('')}</div>`:''}
  ${m.e?`<p class="short">${esc(m.e)}</p>`:''}<div class="ft">${b('close','Cancel','big')}${b('msave','Save','big main grow')}</div></section>`;
}
const root=document.getElementById('app');
function paint(){
  const f=document.activeElement?.dataset||{},t=S.tab,n=book.orders.filter(o=>o.state==='pending').length;
  root.innerHTML=`<div class="top"><span class="brand"><svg viewBox="0 0 24 24"><path d="M12 2a7.5 7.5 0 0 0-7.5 7.5C4.500 15 12 22 12 22s7.500-7 7.500-12.500A7.500 7.500 0 0 0 12 2z"/></svg>Little River Farm</span><span class="smp">Sample orders</span><span class="sp"></span><a class="btn big" href="chef.html">Chef page</a>${b('reset',ic.reset+'Start over','big','aria-label="Start over"')}${b('harvest',ic.plus+'Harvest','big main','data-c="lettuce" data-a="10"')}</div>
  <h1>${t==='orders'?'Restaurant orders':t==='sheet'?'Harvest sheet':'Inventory'}</h1>
  <nav class="tabs" aria-label="Orders">${[['orders',ic.cal,'Orders'],['sheet',ic.basket,'Harvest sheet'],['inv',ic.box,'Inventory']].map(([k,i,l])=>`<button type="button" data-go="tab" data-t="${k}" aria-pressed="${t===k}">${i}${l}${k==='orders'&&n?`<em>${n}</em>`:''}</button>`).join('')}</nav>
  <main>${t==='orders'?ordersTab():t==='sheet'?sheetTab():invTab()}</main>${modal()}
  <div class="say" role="status">${S.msg?`<span>${esc(S.msg)}</span>${S.undo?b('undo','Undo'):''}`:''}</div>`;
  if(f.q!==undefined){const q=root.querySelector('[data-q]');q?.focus();q?.setSelectionRange(99,99)}
}
let timer;const say=(m,undo)=>{S.msg=m;S.undo=undo||null;clearTimeout(timer);timer=setTimeout(()=>{S.msg='';S.undo=null;paint()},6000)};
const snap=()=>{const x=[structuredClone(book),{...picked},structuredClone({rev:S.rev,pack:S.pack,sel:S.sel})];return()=>{book=x[0];picked=x[1];Object.assign(S,x[2])}};
const order=()=>book.orders.find(o=>o.key===S.sel);
const num=(v,c)=>{const n=Math.round(Number(v)*1000);return Number.isFinite(n)&&n>=0&&(c.unit!=='head'||n%1000===0)?n:null};
const top=()=>{if(innerWidth<900)root.querySelector('.det')?.scrollIntoView({block:'start'})};
root.addEventListener('click',e=>{
  const x=e.target.closest('[data-go]');if(!x||x.disabled)return;const g=x.dataset.go,i=+x.dataset.i,o=order(),c=x.dataset.c;let scroll=false;
  try{
    if(g==='tab')S.tab=x.dataset.t;
    if(g==='pick'){S.sel=x.dataset.k;S.tab='orders';scroll=true}
    if(g==='find'){S.find=!S.find;if(!S.find)S.q=''}
    if(g==='yes')S.rev[o.key][i]==='approve'?delete S.rev[o.key][i]:S.rev[o.key][i]='approve';
    if(g==='no'){const r=S.rev[o.key];r[i]&&r[i]!=='approve'?delete r[i]:r[i]=WHY[0]}
    if(g==='rest')o.lines.forEach((l,j)=>S.rev[o.key][j]||='approve');
    if(g==='confirm'){const un=snap(),r=S.rev[o.key],d=o.lines.map((l,j)=>r[j]),yes=d.includes('approve');
      act(yes?{action:'reserve',key:o.key,decisions:d,amounts:o.lines.map((l,j)=>d[j]==='approve'?l.requested:0)}:{action:'decline',key:o.key,decisions:d},o.buyer);say(o.name+(yes?' approved. It is on the harvest sheet.':' declined.'),un)}
    if(g==='less'||g==='more'){const l=o.lines[i],p=S.pack[o.key][i],s=crop(l.row).step*1000;p.n=Math.min(l.approved,Math.max(0,p.n+(g==='more'?s:-s)));p.done=false}
    if(g==='tick')S.pack[o.key][i].done=!S.pack[o.key][i].done;
    if(g==='all')S.pack[o.key].forEach(p=>p.done=true);
    if(g==='finish'){const un=snap();act({action:'pack',key:o.key,packed:S.pack[o.key].map(p=>({amount:p.n,loss:false}))});say(o.name+' packed. Final total '+cash(total(order())),un)}
    if(g==='decline'){const un=snap();act({action:'decline',key:o.key});say(o.name+' declined.',un)}
    if(g==='go'){const un=snap();act({action:'dispatch',key:o.key});say(o.name+' is on the way.',un)}
    if(g==='review'){S.sel=book.orders.find(q=>q.day===S.sheetDay&&q.state==='pending').key;S.tab='orders'}
    if(g==='packday'){S.date=S.sheetDay;S.sel=(book.orders.find(q=>q.day===S.sheetDay&&q.state==='reserved')||book.orders.find(q=>q.day===S.sheetDay&&q.state==='final')).key;S.tab='orders'}
    if(g==='print')return print();
    if(g==='harvest'||g==='use')S.modal={kind:g,c,n:g==='use'?crop(c).step*2:+x.dataset.a,r:'Farm stand'};
    if(g==='mc'){S.modal.c=c;S.modal.e=''}
    if(g==='mr')S.modal.r=x.dataset.r;
    if(g==='mless'||g==='mmore'){const s=crop(S.modal.c).step;S.modal.n=Math.max(0,Math.round((+S.modal.n+(g==='mmore'?s:-s))*1000)/1000)}
    if(g==='close')S.modal=null;
    if(g==='msave'){const m=S.modal,k=crop(m.c),n=num(m.n,k);if(!n){m.e=k.unit==='head'?'Enter whole heads.':'Enter an amount.'}else{const un=snap();try{if(m.kind==='use')act({action:'other',row:k.id,unit:k.unit,week:WEEK,amount:n,reason:m.r});else picked[k.id]=Math.round((picked[k.id]||0)*1000+n)/1000;S.modal=null;say(u(n,k.unit)+' '+k.name.toLowerCase()+(m.kind==='use'?' · '+m.r:' picked'),un)}catch(err){m.e=err.message}}}
    if(g==='undo'){const r=book.revision;S.undo?.();book.revision=r+1;S.msg='';S.undo=null}
    if(g==='reset')start(fresh());
  }catch(err){say(err.message)}
  if(!['tab','pick','find'].includes(g))keep();
  paint();if(scroll)top();
});
root.addEventListener('change',e=>{const d=e.target.dataset;
  if(d.set){S[d.set]=e.target.value;if(d.set==='date'&&!orders().some(o=>o.key===S.sel))S.sel=orders()[0]?.key}
  if(d.why)S.rev[S.sel][+d.why]=e.target.value;
  if(d.n){const o=order(),l=o.lines[+d.n],n=num(e.target.value,crop(l.row));if(n===null||n>l.approved)say('Enter up to '+u(l.approved,l.unit)+'.');else Object.assign(S.pack[o.key][+d.n],{n,done:false})}
  if(d.m!==undefined)S.modal.n=e.target.value;
  if(d.q===undefined)paint()});
root.addEventListener('input',e=>{if(e.target.dataset.q!==undefined){S.q=e.target.value;paint()}if(e.target.dataset.m!==undefined)S.modal.n=e.target.value});
addEventListener('keydown',e=>{if(e.key==='Escape'&&S.modal){S.modal=null;paint()}});
// An order sent from the chef page in another tab arrives here. An answer waiting for Undo would bring back the older book, so it goes.
onChange(()=>{const known=new Set(book.orders.map(o=>o.key));({book,picked}=load());S.undo=null;const o=book.orders.find(x=>!known.has(x.key));
  if(!book.orders.some(x=>x.key===S.sel))S.sel=book.orders[0].key;if(o)say('New order from '+o.name+' for '+long(o.day));paint()});
start(load());keep();paint();
