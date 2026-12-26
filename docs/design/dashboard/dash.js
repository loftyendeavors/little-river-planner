/* The first page: where the work stands, what waits on him, decisions he can press. Its words come from the store: document board/now, written by Claude, never from this file. */
const DASH=(()=>{
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
let B=null,A={},T={},NOTES=[],db=null,none=false,root=null,ctx=null,draft='',busy='';
try{draft=localStorage.getItem('planner-note')||''}catch(e){}
const STEP=['Waiting','Reading','Working','Checking','In review','Done'];
const day=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const days=s=>Math.round((day(s)-new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()))/864e5);
const when=t=>{const d=new Date(t);if(isNaN(d))return'';const n=new Date(),h=d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}).toLowerCase();return d.toDateString()==n.toDateString()?h:d.toLocaleDateString('en-US',{month:'short',day:'numeric'})+', '+h};
const short=s=>day(s).toLocaleDateString('en-US',{month:'short',day:'numeric'});
const arr=v=>Array.isArray(v)?v:[],str=v=>v==null?'':String(v);
const say=(id,v)=>{const p=A[id];A[id]=v;paint();if(!db)return;db.doc('answers/'+id).set(v).catch(()=>{A[id]=p;busy='That didn’t save. Press it again.';paint()})};
const tick=(id,on)=>{const p=T[id];T[id]={on,at:new Date().toISOString()};paint();if(!db)return;db.doc('ticks/'+id).set(T[id]).catch(()=>{T[id]=p;busy='That didn’t save. Press it again.';paint()})};
function card(h,small,cls){const s=el('section','d-card '+(cls||'')),t=el('h2','',h);if(small)t.append(el('small','',small));s.append(t);return s}
function open(){const L=ctx.pages.filter(p=>!ctx.mark(p));return L.length}
function waits(){const left=open(),asks=arr(B&&B.asks).filter(a=>!A[a.id]||!A[a.id].w),you=arr(B&&B.you).filter(y=>!(T[y.id]&&T[y.id].on)),n=(left?1:0)+asks.length+you.length;
 const s=card('Waits on you',n?String(n):'Nothing','you');
 if(ctx.pages.length){const f=ctx.first(),k=el('button','d-main');const w=el('span');w.append(el('b','',left?(left<ctx.pages.length?'Carry on with the review book':'Open the review book'):'See your answers'),el('small','',left?`${left} of ${ctx.pages.length} pages left`:'Every page answered'));k.append(w,el('i','','›'));k.onclick=()=>ctx.go(f?f.id:'end');s.append(k)}
 arr(B&&B.asks).forEach(a=>{const b=el('div','d-ask'),o=el('div','op'),c=A[a.id]||{};b.append(el('h3','',str(a.q)));if(a.why)b.append(el('p','',str(a.why)));o.setAttribute('role','group');o.setAttribute('aria-label',str(a.q));
  arr(a.options).forEach((w,i)=>{const k=el('button',c.w==w?'on':'',str(w));k.setAttribute('aria-pressed',c.w==w);if(i===a.adv)k.append(el('small','','My advice'));k.onclick=()=>say(a.id,{w:c.w==w?'':w,q:str(a.q),at:new Date().toISOString()});o.append(k)});b.append(o);s.append(b)});
 const all=arr(B&&B.you);if(all.length){const u=el('ul','d-you');all.forEach(y=>{const l=el('li'),on=!!(T[y.id]&&T[y.id].on),k=el('button',on?'on':'');k.setAttribute('role','checkbox');k.setAttribute('aria-checked',on);k.setAttribute('aria-label',str(y.t));k.onclick=()=>tick(y.id,!on);const w=el('div');w.append(el('b','',str(y.t)));if(y.say)w.append(el('span','',str(y.say)));l.append(k,w);if(y.by&&!on){const d=days(y.by);l.append(el('em',d<=3?'hot':'',d<0?'Late, '+short(y.by):'By '+short(y.by)))}u.append(l)});s.append(el('h3','d-h3','Only you can do'),u)}
 if(busy)s.append(el('p','d-bad',busy));return s}
function jobs(){const J=arr(B&&B.jobs),s=card('In hand',J.length?`${J.length} jobs`:'');if(!J.length){s.append(el('p','d-mute','Nothing is running.'));return s}
 s.querySelector('h2').firstChild.textContent='What the agents are doing';const u=el('ul','d-jobs');J.forEach(j=>{const l=el('li',str(j.state)),n=Math.max(0,Math.min(5,+j.step||0)),b=el('div','bar');b.setAttribute('role','img');b.setAttribute('aria-label',`Step ${n} of 5`);for(let i=1;i<=5;i++)b.append(el('i',i<=n?'on':''));
  const w={ready:'Ready',stuck:'Held',done:'Done'}[j.state]||STEP[n];const h=el('div','r');h.append(el('b','',str(j.t)),el('em','',w));l.append(h,b);if(j.say)l.append(el('span','',str(j.say)));if(j.at)l.append(el('small','','Last word '+when(j.at)));u.append(l)});s.append(u);return s}
function order(){const s=card('The order of work','Changes only on your word');const o=el('ol','d-ord');arr(B&&B.stages).forEach(g=>{const l=el('li'),h=el('div','r'),of=+g.of||0,d=+g.done||0;h.append(el('b','',str(g.t)),el('em','',of?`${d} of ${of}`:''));l.append(h);if(of){const b=el('div','fill'),i=el('i');i.style.width=Math.min(100,d/of*100)+'%';b.append(i);l.append(b)}const x=[g.by?'By '+short(g.by)+'. ':'',str(g.say)].join('');if(x)l.append(el('span','',x));o.append(l)});s.append(o);return s}
const CK={green:'All checks passed',red:'A check failed',running:'Checks running',draft:'Being built',none:'Not checked yet',behind:'Being fitted to the newest version'};
function whole(){const g=B&&B.all;if(!g||!+g.of)return null;const of=+g.of,N=[['done','In the planner',+g.done||0],['ready','Built, waiting to go in',+g.ready||0],['going','Being built',+g.going||0]];N.push(['rest','Not started',Math.max(0,of-N.reduce((a,x)=>a+x[2],0))]);
 const s=card('The whole redesign',`${of} jobs`),b=el('div','d-whole');b.setAttribute('role','img');b.setAttribute('aria-label',N.map(x=>x[2]+' '+x[1]).join(', '));N.forEach(([c,,n])=>{if(!n)return;const i=el('i',c);i.style.flexGrow=n;b.append(i)});const u=el('ul','d-key4');N.forEach(([c,t,n])=>{const l=el('li',c);l.append(el('b','',String(n)),el('span','',t));u.append(l)});s.append(b,u);return s}
function hub(){const g=B&&B.gh;if(!g)return null;const s=card('GitHub','Read '+when(g.at)),m=g.main||{},h=el('p','d-main1 '+str(m.s));h.append(el('b','',m.s=='green'?'The live planner is healthy':m.s=='red'?'The live planner has a failed check':'The live planner is being checked'),el('span','','Last change '+when(m.when)));s.append(h);
 const row=p=>{const l=el('li',str(p.s)),a=el('a');if(/^https:\/\//.test(str(p.url))){a.href=p.url;a.target='_blank';a.rel='noopener'}a.append(el('b','',str(p.t)),el('span','',p.ready?'Ready. Waits for your word in the chat':[p.held?'':CK[p.s]||'',str(p.say)].filter(Boolean).join('. ')));l.append(a,el('em','','#'+p.n));return l};
 const L=arr(g.prs),H=L.filter(p=>p.held),u=el('ul','d-prs');L.filter(p=>!p.held).forEach(p=>u.append(row(p)));s.append(u);
 if(H.length){const k=el('button','d-key',shown?'Hide the held ones':`${H.length} more, held on purpose`),v=el('ul','d-prs');v.hidden=!shown;k.setAttribute('aria-expanded',shown);H.forEach(p=>{const l=row(p);l.className='held';v.append(l)});k.onclick=()=>{shown=!shown;paint()};s.append(v,k)}
 s.append(el('p','d-mute d-foot',`${+g.merged||0} changes went in since yesterday. ${+g.open||0} jobs are open in all.`));return s}
function done(){const D=arr(B&&B.done);if(!D.length)return null;const s=card('Finished lately');const u=el('ul','d-done');D.slice(0,8).forEach(d=>{const l=el('li');l.append(el('b','',str(d.t)),el('span','',str(d.at)));u.append(l)});s.append(u);return s}
function note(){const s=card('Tell Claude','','note1'),t=el('textarea'),k=el('button','d-key','Leave it for the next round');t.id='d-note';t.placeholder='An idea, a change, something that looks wrong';t.setAttribute('aria-label','A note to Claude');t.value=draft;t.oninput=()=>{draft=t.value;try{localStorage.setItem('planner-note',draft)}catch(e){}};
 k.onclick=async()=>{const x=draft.trim();if(!x||!db)return;k.disabled=true;const id='n'+Date.now();try{await db.doc('notes/'+id).set({text:x,at:new Date().toISOString(),read:false});draft='';t.value='';try{localStorage.removeItem('planner-note')}catch(e){}busy=''}catch(e){busy='Your note didn’t save. It is still in the box.'}k.disabled=false;paint()};s.append(t,k);
 const box=el('div');box.className='d-notes';s.append(box);return s}
function notes(box){box.textContent='';NOTES.slice(0,6).forEach(n=>{const l=el('div','d-n'),w=el('div');w.append(el('p','',n.text),el('span','',when(n.at)+(n.read?'. Read'+(n.reply?': '+n.reply:''):'. Not read yet')));l.append(w);if(!n.read){const k=el('button','','Take back');k.onclick=()=>db&&db.doc('notes/'+n.id).delete().catch(()=>{});l.append(k)}box.append(l)})}
function books(){const L=arr(B&&B.books).filter(b=>/^https:\/\//.test(str(b.url)));if(!L.length)return null;const s=card('Earlier review books');const u=el('div','d-books');L.forEach(b=>{const a=el('a','',str(b.t));a.href=b.url;a.target='_blank';a.rel='noopener';if(b.say)a.append(el('small','',str(b.say)));u.append(a)});s.append(u);return s}
let P={},shown=false;
function build(){root=el('div','dash');const top=el('div','d-top');P.h=el('h1','','Little River Planner');P.s=el('p','d-say');P.t=el('p','d-when');P.c=el('div','d-count');const w=el('div');w.append(P.h,P.s,P.t);top.append(w,P.c);
 const g=el('div','d-grid'),l=el('div','col'),q=el('div','col'),put=(c,k)=>{P[k]=el('div','in o-'+k);c.append(P[k])};['wait','order','note','books'].forEach(k=>put(l,k));['whole','jobs','hub','done'].forEach(k=>put(q,k));P.note.append(note());g.append(l,q);root.append(top,g);P.toc=el('div');root.append(P.toc)}
function paint(){if(!root||!root.isConnected)return;const f=document.activeElement,key=f&&root.contains(f)&&f.id!='d-note'?f.textContent:null;
 P.s.textContent=B?str(B.line):none?'The live board can’t be reached here. The review book still works.':'Fetching the board';
 let st='';if(B){const m=Math.round((Date.now()-new Date(B.at))/6e4);st=(B.running?(m>40?`No word since ${when(B.at)}. Claude works only while it is answering you in the chat.`:'Working now. ')+(m>40?'':'Last word '+when(B.at)):`Stopped at ${when(B.at)}. ${str(B.stop)||'Write “go on” in the chat to start the next round.'}`);P.t.className='d-when'+(B.running&&m<=40?' live':'')}P.t.textContent=st;
 P.c.textContent='';if(B&&B.goal){const d=days(B.goal.date);P.c.append(el('b','',d>=0?String(d):'0'),el('span','',`${d==1?'day':'days'} to ${str(B.goal.t)}, ${short(B.goal.date)}`))}
 const fill=(k,x)=>P[k].replaceChildren(...[x].filter(Boolean));fill('wait',waits());fill('order',order());fill('whole',whole());fill('jobs',jobs());fill('hub',hub());fill('done',done());fill('books',books());notes(P.note.querySelector('.d-notes'));
 P.toc.replaceChildren(ctx.toc());
 if(key){const b=[...root.querySelectorAll('button')].find(x=>x.textContent==key);b&&b.focus({preventScroll:true})}}
return{
 setup(c){ctx=c},
 show(host){if(!root)build();host.append(root);paint()},
 on:()=>!!(root&&root.isConnected),paint,
 wire(d){db=d;if(!d){none=true;paint();return}
  d.doc('board/now').onSnapshot(s=>{if(s.exists)B=s.data();paint()},()=>{none=!B;paint()});
  d.collection('answers').onSnapshot(s=>{A={};s.docs.forEach(x=>A[x.id]={...x.data()});paint()},()=>{});
  d.collection('ticks').onSnapshot(s=>{T={};s.docs.forEach(x=>T[x.id]={...x.data()});paint()},()=>{});
  d.collection('notes').onSnapshot(s=>{NOTES=s.docs.map(x=>{const v=x.data();return{id:x.id,text:str(v.text),at:str(v.at),read:!!v.read,reply:str(v.reply)}}).sort((a,b)=>a.at<b.at?1:-1);paint()},()=>{});
  setInterval(paint,60000)}}
})();
