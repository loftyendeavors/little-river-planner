/* When a planting fails under a roof: the kept field page (js/failpage.js, css/page-fail.css) with the answers a house needs. */
(function(){
'use strict';
const {h,s}=LRFUI,P=LRFParts,E=LRFEngine,iso=E.d2s,add=E.addDays;
const Q=new URLSearchParams(location.search),MONTHS=LRFUI.MONTHS&&LRFUI.MONTHS[0].length>3?LRFUI.MONTHS:['January','February','March','April','May','June','July','August','September','October','November','December'];
const day=d=>`${MONTHS[d.getMonth()]} ${d.getDate()}`,title=t=>t.replace(/(^|[\s-])[a-z]/g,c=>c.toUpperCase()),weeksOf=n=>`${n} week${n===1?'':'s'}`;
const one=n=>LRFUI.cropOne(n).replace(/^(Indeterminate|Vining) /i,'').toLowerCase();
const base=n=>LRFUI.cropName(n).split(' · ')[0].replace(/^(Indeterminate|Vining) /,'').toLowerCase();
if(matchMedia('(max-width:700px)').matches)document.body.classList.add('phone');
const c=houseCase(drawnPlan(),Q.get('p')||'p0109',Q.get('on')||'2027-04-20'),crop=base(c.r.c.name),house=c.garden.replace(/^Production /,'');
const st={at:0,pick:0,all:false,here:iso(add(c.today,7)),told:{},words:null};
const list=()=>{const b=c.bought(st.here);return[c.again,b,...c.rest].filter(Boolean)};
const FIRST=4,box=h('dialog.np.np-fp');document.body.append(box);
const choice=()=>st.pick<0?null:list()[st.pick];
const nameOf=x=>x.again?`${title(crop)} Again`:x.bought?`${title(crop)}, Plants Bought In`:title(base(x.crop.name));
const steps=[...(list().length?['bed']:[]),...(c.who.length?['kitchens']:[]),'done'];

function span(){const all=list(),a=new Date(Math.min(c.lost.first,...all.map(x=>x.first))),z=new Date(Math.max(c.lost.last,...all.map(x=>x.last))),from=new Date(a.getFullYear(),a.getMonth(),1),to=new Date(z.getFullYear(),z.getMonth()+1,1),months=[];for(let d=from;d<to;d=new Date(d.getFullYear(),d.getMonth()+1,1))months.push(d);return{from,days:E.dayDiff(to,from),months}}
function hill(on,a,b,look){const at=d=>E.dayDiff(d,on.from)/on.days*390,l=at(a),r=at(add(b,1)),e=Math.min(14,(r-l)/2.2),n=v=>v.toFixed(1);return s('path',{'data-look':look,d:`M${n(l)} 36C${n(l+e*.6)} 36 ${n(l+e*.4)} 6 ${n(l+e)} 6H${n(r-e)}C${n(r-e*.4)} 6 ${n(r-e*.6)} 36 ${n(r)} 36Z`})}
function option(i,on){
 const x=i<0?null:list()[i],kin=c.rest.filter(q=>q.other).length===1&&c.rest.some(q=>!q.other),el=h('label.np-fp-opt',{dataset:{hook:'fail-choice'}},h('input',{type:'radio',name:'pick',checked:st.pick===i,onchange:()=>{st.pick=i;draw(true)}}),
  h('b',x?nameOf(x):'Leave It Open'),x?h('span.np-fp-n',weeksOf(x.weeks)):null,
  x?h('small',x.bought?`In the bed ${day(x.field)}`:x.sow?`Sow today, plant ${day(x.field)}`:'Sow today'):h('small','Decide later'),
  x?h('small',`Picks ${day(x.first)} to ${day(x.last)}`):null,
  x&&x.other&&kin?h('small.hs-note','The only one here from another family'):null,
  x&&x.light?h('small.np-fp-seed','Fall light may make it later'):null,
  x?s('svg',{viewBox:'0 0 390 36',preserveAspectRatio:'none','aria-hidden':'true'},hill(on,c.lost.first,c.lost.last,'lost'),hill(on,x.first,x.last,'new')):null);
 if(!x||!x.bought||st.pick!==i)return el;
 /* the one date nobody can look up: when the plants are here */
 const move=n=>{const d=add(E.s2d(st.here),n);if(d<c.today||!c.bought(iso(d)))return;st.here=iso(d);draw(true)};
 el.insertBefore(h('div.hs-by',{role:'group','aria-label':'Plants here by'},h('span','Plants here by'),P.key('',()=>move(-7),{icon:'minus',label:'A week sooner',shut:add(E.s2d(st.here),-7)<c.today}),h('output',day(E.s2d(st.here))),P.key('',()=>move(7),{icon:'plus',label:'A week later',shut:!c.bought(iso(add(E.s2d(st.here),7)))})),el.querySelector('svg'));
 return el}
function bed(){
 const all=list(),on=span(),shown=st.all?all.length:Math.min(FIRST,all.length),more=all.length-shown;
 return[h('h2',{tabindex:-1},'What goes in the bed?'),h('p.np-fp-say',`${Math.round(c.lost.units)} ${c.lost.unit} of ${crop} is lost, picked over ${weeksOf(c.lost.weeks)}. These still have time.`),
  h('div.np-fp-months',{'aria-hidden':'true'},on.months.map(d=>h('span',{style:{flexGrow:String(E.dayDiff(new Date(d.getFullYear(),d.getMonth()+1,1),d))}},MONTHS[d.getMonth()].slice(0,3)))),
  h('div.np-fp-opts',{role:'radiogroup','aria-label':'What goes in the bed'},all.slice(0,shown).map((x,i)=>option(i,on)),st.all||!more?option(-1):null),
  !st.all&&more?P.key(`${more} More, or Leave It Open`,()=>{st.all=true;draw(true)},{look:'quiet'}):null,
  c.blind?h('p.hs-why',`Shown in weeks, because Crops has no pounds a week for ${crop}.`):null]}
const stretch=()=>({from:E.s2d(c.short[0].week),to:add(E.s2d(c.short.at(-1).week),6)});
const lb=n=>`${Math.round(n)} lb`;
function words(){if(st.words!=null)return st.words;const {from,to}=stretch();return`We lost a bed of greenhouse ${crop} this week. From ${day(from)} to ${day(to)} we’ll have less than you asked for. After that you should get your full amount. Sorry for the trouble.`}
function kitchens(){
 const {from,to}=stretch(),low=Math.min(...c.short.map(x=>x.left)),want=c.short[0].want,area=h('textarea',{rows:5,'aria-label':'Words to the kitchens',oninput:e=>{st.words=e.target.value}});area.value=words();
 return[h('h2',{tabindex:-1},'Who needs to know?'),h('p.np-fp-say',`From ${day(from)} to ${day(to)} the other beds give ${lb(low)} a week, and ${lb(want)} is promised. After that there is enough.`),
  h('div.np-fp-words',area),h('ul.np-fp-who',c.who.map(k=>{const phone=document.body.classList.contains('phone'),told=st.told[k.id];return h('li',h('p',h('b',k.name),h('small',`${lb(k.want)} a week`)),P.key(told?(phone?'Opened':'Copied'):phone?'Text':'Copy',()=>{st.told[k.id]=true;draw(true)},{icon:told?'tick':null,look:told?'quiet':null}))}))]}
const HILLS=['M0 190C70 160 130 165 195 188S320 206 390 170V300H0Z','M0 222C70 196 130 198 195 220S320 236 390 206V300H0Z','M0 252C70 230 130 232 195 252S320 266 390 240V300H0Z','M0 280C70 262 130 262 195 280S320 292 390 270V300H0Z'];
function done(){
 const x=choice(),left=c.who.filter(k=>!st.told[k.id]),rows=[];
 if(!x)rows.push(['Now','The bed is open']);
 else if(x.bought)rows.push(['Today','Order the plants'],[day(x.field),`Plant in ${house}`]);
 else if(x.sow)rows.push(['Today','Sow in trays'],[day(x.field),`Plant in ${house}`]);else rows.push(['Today','Sow in the bed']);
 if(x)rows.push([day(x.first),'First pick']);
 if(left.length)rows.splice(x?1:0,0,['Today',`Tell ${left.length===1?left[0].name:left.length+' kitchens'}`]);
 return[h('div.np-fp-hero',s('svg',{viewBox:'0 0 390 300',preserveAspectRatio:'none','aria-hidden':'true'},HILLS.map(d=>s('path',{d}))),h('h2',{tabindex:-1},x?`${title(base(x.crop.name))} Are Next`:'The Bed Is Open'),h('p',`${house} bed ${c.bed}, ${c.ft} ft`)),
  h('ul.np-fp-steps',rows.map(([w,t])=>h('li',h('time',w),h('b',t)))),h('footer',P.key('Undo',()=>{st.at=0;st.told={};st.words=null;draw()},{look:'white',big:true}),P.key('Done',()=>{st.at=0;st.told={};draw()},{look:'go',big:true}))]}
function draw(stay){
 const page=steps[st.at],y=box.scrollTop,keys=()=>[...box.querySelectorAll('input,button,textarea')],held=stay?keys().indexOf(document.activeElement):-1,name=held<0?'':document.activeElement.ariaLabel,n=steps.length-1,phone=document.body.classList.contains('phone'),x=choice();box.dataset.page=page;
 const go=d=>{st.at=Math.max(0,st.at+d);draw()};
 const head=h('header',phone||st.at?P.key('',()=>go(-1),{icon:'left',look:'white',label:'Back'}):null,h('h1',`${c.name} Failed`,h('small',`${house} bed ${c.bed}, ${c.ft} ft`)),n>1?h('span.np-fp-dots',{role:'img','aria-label':`Question ${st.at+1} of ${n}`},Array.from({length:n},(_,i)=>h('i',{'data-on':i<=st.at}))):null,phone?null:P.key('',()=>{},{icon:'close',look:'white',label:'Close'}));
 const foot=page==='bed'?P.key(x?(x.bought?`Buy ${title(one(x.crop.name))} Plants`:`Plant ${title(base(x.crop.name))}`):'Leave It Open',()=>go(1),{look:'go',big:true}):[!phone&&st.at?P.key('Back',()=>go(-1),{look:'white',big:true}):null,P.key(c.who.every(k=>st.told[k.id])?'Finish':'Finish, Tell Later',()=>go(1),{look:'go',big:true})];
 box.replaceChildren(...(page==='done'?done():[head,h('div.np-fp-body',page==='bed'?bed():kitchens()),h('footer',foot)]));box.scrollTop=stay?y:0;const back=(name&&(keys().find(k=>k.ariaLabel===name&&!k.disabled)||box.querySelector('.hs-by button:not(:disabled)')))||keys()[held];if(held>=0&&back)back.focus({preventScroll:true});if(!stay&&box.open)box.querySelector('h2').focus()}
if(Q.get('pick'))st.pick=+Q.get('pick');if(Q.get('all'))st.all=true;if(Q.get('told'))st.told[Q.get('told')]=true;if(Q.get('step'))st.at=Math.max(0,steps.indexOf(Q.get('step')));
window.CASE=c;draw();box.showModal();box.querySelector('h2').focus();
})();
