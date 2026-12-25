{
const $=(s,r=document)=>r.querySelector(s),el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const PG=BOOK.pages,byId=Object.fromEntries(PG.map(p=>[p.id,p])),ANS=PG,LS='review-book-4';
let R={},D={};try{const o=JSON.parse(localStorage.getItem(LS)||'{}');R=o.R||{};D=o.D||{}}catch(e){}
const book=$('#book');const nudged={};let cur=null,col=null,failed=false,waited=false,busy={},timer={},moved=false,dict=null;
const local=()=>{try{localStorage.setItem(LS,JSON.stringify({R,D}))}catch(e){}};
const rec=id=>R[id]=R[id]||{a:'',t:'',q:{}};
const KEYS=[['keep','Approve'],['change','Change'],['no','Deny']];
const SAID={keep:'Approved',change:'Change',no:'Denied'},word=(p,a)=>{if(p.only)return a?'Answered':'';const k=KEYS.find(x=>x[0]==a);return k?k[1]:''};
const mark=p=>p.only?(left(p)?'':'done'):R[p.id]&&R[p.id].a||'';
const left=p=>(p.asks||[]).filter(k=>!(R[p.id]&&R[p.id].q&&R[p.id].q[k[0]])).length;

/* saving: this device first, then where Claude reads it */
function state(){const s=$('#state'),n=Object.keys(D).length;let t='Saved',bad=false;if(!col){t=waited?'Kept on this device only':'Connecting';bad=waited}else if(failed&&n){t='Not saved yet';bad=true}else if(n)t='Saving';s.textContent=t;s.classList.toggle('bad',bad)}
function change(id,wait){const r=rec(id);r.at=new Date().toISOString();D[id]=r.at;local();paint();clearTimeout(timer[id]);timer[id]=setTimeout(()=>put(id),wait||0);state()}
async function put(id){if(!col||busy[id]||!D[id])return state();busy[id]=1;const at=D[id],r=R[id],p=byId[id];state();
 try{await col.doc(id).set(JSON.parse(JSON.stringify({a:r.a||'',word:p?word(p,mark(p)):'',t:r.t||'',q:r.q||{},name:p?p.t:id,n:PG.indexOf(p)+1,at})));if(D[id]==at)delete D[id];failed=false}catch(e){failed=true;setTimeout(()=>put(id),6000)}
 delete busy[id];local();if(D[id]&&!failed)put(id);state()}
const flush=()=>Object.keys(D).forEach(id=>{clearTimeout(timer[id]);put(id)});
addEventListener('online',flush);document.addEventListener('visibilitychange',flush);
(async()=>{const slow=setTimeout(()=>{waited=true;state()},12000);let db=null;try{db=await window.claude?.use?.('db')}catch(e){}clearTimeout(slow);waited=true;if(!db)return state();
 col=db.collection('ratings');let first=true;
 col.onSnapshot(s=>{let ch=false;s.docs.forEach(d=>{const v=d.data(),id=d.id;if(!byId[id]||D[id]||busy[id])return;const r=R[id];if(r&&r.at&&String(v.at||'')<=r.at)return;
   R[id]={a:String(v.a||''),t:String(v.t||''),q:{...(v.q||{})},at:String(v.at||'')};ch=true;
   if(cur==id&&!(document.activeElement&&document.activeElement.tagName=='TEXTAREA'))draw(id,true)});
  if(first&&!(s.metadata&&s.metadata.fromCache)){first=false;flush();if(!moved&&!cur)draw('',true)}
  if(ch){local();paint();if(!cur)draw('',true)}state()},()=>{failed=true;state()});state()})();
(async()=>{try{dict=await window.claude?.use?.('dictation')}catch(e){}if(dict&&cur&&byId[cur])draw(cur,true)})();

/* pictures: [file, whole width, whole height, x, y, width, height, words] */
const crop=(s,lazy)=>{const[f,W,H,x,y,w,h,c]=s,d=el('span','crop'),i=el('img');d.style.aspectRatio=w+'/'+h;i.alt=c;if(lazy)i.loading='lazy';i.decoding='async';i.draggable=false;i.src='img/'+f;i.style.width=W/w*100+'%';i.style.left=-x/w*100+'%';i.style.top=-y/h*100+'%';d.append(i);return d};
const small=n=>{const d=el('span','sm'),c=BOOK.cols,r=BOOK.rows;d.style.backgroundSize=c*100+'% '+r*100+'%';d.style.backgroundPosition=(n%c)/(c-1)*100+'% '+(r>1?Math.floor(n/c)/(r-1)*100:0)+'%';return d};
function pics(p){const b=el('div','pics');
 if(p.list)p.list.forEach(([h,L])=>{const c=el('section','next1');c.append(el('h2','',h));const u=el('ul');L.forEach(([x,y])=>{const l=el('li');l.append(el('b','',x),y?' '+y:'');u.append(l)});c.append(u);b.append(c)});
 if(!p.shots.length)return b;
 const f=p.shots[0],h=el('button','hero');h.append(crop(f),el('span','cap',f[7]));h.style.maxWidth=f[6]>f[5]*1.2?`min(100%,${Math.round(f[5]/f[6]*100)}vh)`:Math.max(560,Math.round(f[5]*1.25))+'px';h.onclick=()=>look(p.shots,0);b.append(h);
 if(p.marks){const o=el('ol','marks');p.marks.forEach(m=>{const[x,y]=m.split('|'),l=el('li');l.append(el('b','',x),y?' '+y:'');o.append(l)});b.append(o)}
 if(p.shots.length>1){const g=el('div','grid');p.shots.slice(1).forEach((s,i)=>{const k=el('button',s[6]>s[5]*1.2?'p':s[5]>s[6]*3.2?'w':'');k.append(crop(s,true),el('span','cap',s[7]));k.onclick=()=>look(p.shots,i+1);g.append(k)});b.append(g)}
 return b}

/* a page of the book */
function draw(id,stay){const y=scrollY;cur=id;book.textContent='';if(id==='')cover();else if(id=='end')end();else one(byId[id]);paint();
 if(!stay){moved=true;scrollTo(0,0);try{history.replaceState(null,'',id?'#'+id:'#start')}catch(e){}}else scrollTo(0,y)}
const go=d=>{const n=PG.indexOf(byId[cur])+d;draw(n<0?'':n>=PG.length?'end':PG[n].id)};
function one(p){const s=BOOK.sec.find(x=>x[0]==p.sec),pg=el('div','pg'),side=el('div','side'),txt=el('div','txt');
 const wh=el('p','where',`${PG.indexOf(p)+1} of ${PG.length}, ${s[1]}`);wh.append(el('b'));txt.append(wh,el('h1','',p.t));if(p.line)txt.append(el('p','lead',p.line));const inf=el('div','inf'),a=el('div','ans');let t0;if(p.fault){const x=el('p','fault');x.append(el('b','','To know: '),p.fault);txt.append(x)}
 const f=el('div','facts'),add=(c,t,k)=>{const x=el('p',c);if(k)x.append(el('b','',k+' '));x.append(t);f.append(x);return x};
 for(let i=0;p.said&&i<p.said.length;i+=2)add('said','“'+p.said[i]+'”').append(el('small','','You, '+p.said[i+1]));
 if(p.note)add('',p.note);if(p.made)add('',p.made,'Made up:');
 for(const[file,name]of p.press||[]){const k=el('button','go',name);k.onclick=()=>open(file,name);inf.append(k)}
 if(f.children.length)inf.append(f);side.append(txt);
 if(p.asks){const A=el('div','asks');for(const[k,t,O,adv,lab]of p.asks){const e=el('div','ak'),o=el('div','op');o.setAttribute('role','group');o.setAttribute('aria-label',t);e.append(el('p','',t),o);O.forEach((w,i)=>{const b=el('button','',w);b.dataset.q=k;b.dataset.w=w;if(i===adv)b.append(el('small','',lab));b.onclick=()=>{const q=rec(p.id).q;q[k]=q[k]==w?'':w;change(p.id);if(q[k]&&/write it$/.test(w)){a.classList.add('noting');paint();t0.focus()}};o.append(b)});A.append(e)}side.append(A)}
 side.append(inf);
 const k0=el('div','keys');{const k=k0;KEYS.forEach(([v,t])=>{const b=el('button',v,t);b.dataset.a=v;b.onclick=()=>pick(p,v);k.append(b)});if(!p.only)a.append(k)}
 const n=el('div','note'),t=el('textarea');t.id='note-'+p.id;t0=t;t.placeholder='Your comment. Write, or use your keyboard’s microphone';t.setAttribute('aria-label','Your comment');t.value=rec(p.id).t||'';t.oninput=()=>{rec(p.id).t=t.value;change(p.id,700)};t.onblur=()=>{if(D[p.id]){clearTimeout(timer[p.id]);put(p.id)}};n.append(t);if(dict)n.append(mic(p,t));
 const v=el('div','nav'),b1=el('button','','Back'),b2=el('button','nt','Comment'),b3=el('button','next','Next');b1.onclick=()=>go(-1);b3.onclick=()=>{const A=$('.asks'),q=A&&A.getBoundingClientRect();if(A&&left(p)&&!nudged[p.id]&&q.top>innerHeight-150){nudged[p.id]=1;A.scrollIntoView({block:'center'});return}go(1)};b2.onclick=()=>{const on=a.classList.toggle('noting');paint();if(on)t.focus({preventScroll:true})};v.append(b1,b2,b3);a.append(n,v);side.append(a);
 pg.append(pics(p),side);book.append(pg);
 const nx=PG[PG.indexOf(p)+1];if(nx&&nx.shots[0]){const i=new Image;i.src='img/'+nx.shots[0][0]}}
function pick(p,a){const r=rec(p.id);r.a=r.a==a?'':a;change(p.id)}
function mic(p,t){const b=el('button','mic');b.setAttribute('aria-label','Speak your note');b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';let on=false,base='';
 const set=x=>{t.value=x;rec(p.id).t=x;change(p.id,700)};
 b.onclick=()=>{if(on){dict.stop();return}base=t.value;const go=dict.start();on=true;b.classList.add('on');mic.now={part:x=>{t.value=(base?base+' ':'')+x},fin:x=>{base=(base?base+' ':'')+x.trim();set(base)},off:()=>{on=false;b.classList.remove('on')}};Promise.resolve(go).catch(()=>{mic.now&&mic.now.off()})};
 if(!mic.wired){mic.wired=true;dict.onPartial(({text})=>mic.now&&mic.now.part(text));dict.onFinal(({text})=>mic.now&&mic.now.fin(text));dict.onState(({state})=>{if(state=='idle'&&mic.now)mic.now.off()})}return b}

/* what is pressed, and how far he is */
function paint(){const n=ANS.filter(p=>mark(p)).length;$('#count').textContent=`${n} of ${ANS.length}`;const st=$('#strip');if(!st.children.length){let q='';PG.forEach(p=>{const i=el('i',p.sec!=q&&q?'s':'');q=p.sec;st.append(i)})}
 PG.forEach((p,i)=>{const e=st.children[i],s=e.classList.contains('s');e.className=(s?'s ':'')+mark(p)+(p.id==cur?' here':'')});
 const p=byId[cur];if(p){const r=rec(cur);book.querySelectorAll('[data-a]').forEach(b=>{const on=b.dataset.a==r.a;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});book.querySelectorAll('[data-q]').forEach(b=>{const on=r.q[b.dataset.q]==b.dataset.w;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  const wb=$('.where b');if(wb)wb.textContent=mark(p)?'. Answered':'';const nx=$('.next'),nt=$('.nt'),a=$('.ans');if(nx)nx.classList.toggle('hot',!!mark(p));if(nt){nt.classList.toggle('has',!!r.t&&!a.classList.contains('noting'));nt.textContent=a.classList.contains('noting')?'Done':'Comment'}}}
const firstLeft=()=>ANS.find(p=>!mark(p));
function toc(only){const t=el('div','toc');for(const[k,name]of BOOK.sec){let L=PG.filter(p=>p.sec==k);const all=L,n=all.filter(p=>mark(p)).length;if(only)L=all.filter(p=>!mark(p)||left(p));if(!L.length)continue;const h=el('h2','',name);if(!only)h.append(el('small','',n==all.length?'All answered':`${all.length-n} left`));t.append(h);
  const g=el('div','gal');L.forEach(p=>{const b=el('button'),m=mark(p),l=left(p);b.append(small(p.th),el('b','',(PG.indexOf(p)+1)+'. '+p.t));
   const tx=(m?SAID[m]||'Answered':'Not answered')+(l?`, ${l} question${l>1?'s':''}${m?' left':''}`:'');b.append(el('span','tag '+m,tx));b.onclick=()=>draw(p.id);g.append(b)});t.append(g)}return t}
function cover(){const c=el('div','cover'),a=el('div'),n=ANS.filter(p=>mark(p)).length,f=firstLeft();a.append(el('h1','','Approve, change or deny'),el('p','','The Map first, 8 pages. Then the 13 polished pages from last night, and what comes next. Add a comment wherever you like.'),el('p','','It saves as you press, so you can stop anywhere and come back. Approve is your “keep it”: only then is a page built.'));
 const k=el('button','go',!f?'See your answers':n?'Carry on':'Start');k.onclick=()=>draw(f?f.id:'end');a.append(k);c.append(a,small(PG[1].th));book.append(c,toc())}
function end(){const e=el('div','end'),n=ANS.filter(p=>mark(p)).length,l=ANS.length-n,ql=PG.reduce((s,p)=>s+left(p),0),c=a=>ANS.filter(p=>mark(p)==a).length;e.append(el('h1','',l?`${l} left to answer`:'That’s all of it'),el('p','',`${c('keep')} approved, ${c('change')} to change, ${c('no')} denied.${ql?` ${ql} question${ql>1?'s':''} still open.`:''}`),el('p','','When you’re done, write “done” in the chat. Claude reads your answers from here.'));
 const f=firstLeft()||PG.find(p=>left(p));if(f){const b=el('button','go g',l?'Go to the first one left':'Go to the open question');b.onclick=()=>draw(f.id);e.append(b)}
 const k=el('button','go','Copy my answers');k.onclick=async()=>{const x=text();try{await navigator.clipboard.writeText(x);k.textContent='Copied'}catch(_){$('textarea',e)?.remove();const t=el('textarea');t.readOnly=true;t.value=x;t.setAttribute('aria-label','Your answers');k.after(t);t.focus();t.select()}};e.append(k);book.append(e);if(f)book.append(toc(true))}
const text=()=>'My answers to book 4\n'+PG.filter(p=>R[p.id]&&(R[p.id].a||mark(p)||R[p.id].t||Object.values(R[p.id].q||{}).some(Boolean))).map(p=>{const r=R[p.id],o=[(PG.indexOf(p)+1)+'. '+p.t+': '+(word(p,mark(p))||'-')];(p.asks||[]).forEach(([k,t])=>{if(r.q[k])o.push('  '+t+' '+r.q[k])});if(r.t)o.push('  '+r.t);return o.join('\n')}).join('\n');

/* the large picture: pull to move, two fingers or the wheel to zoom */
const V=$('#view'),pan=$('#pan');let set=[],at=0,node=null,W0=1,H0=1,z=1,x=0,y=0,min=1,max=4,pt=new Map,g0=null,back=null,down=null,tap=0;
const put2=()=>{node.style.transform=`translate(${x}px,${y}px) scale(${z})`};
const fence=()=>{const a=pan.clientWidth,b=pan.clientHeight,w=W0*z,h=H0*z;x=w<=a?(a-w)/2:Math.min(0,Math.max(a-w,x));y=h<=b?(b-h)/2:Math.min(0,Math.max(b-h,y))};
const zoom=(n,cx,cy)=>{n=Math.min(max,Math.max(min,n));x=cx-(cx-x)*n/z;y=cy-(cy-y)*n/z;z=n;fence();put2();$('#vsize').textContent=z>min*1.05?'Whole':'Closer'};
const closer=()=>{const a=pan.clientWidth,b=pan.clientHeight;return Math.min(max,Math.max(b/H0,Math.min(1,a/W0*2.4),min*1.6))};
function show(i){at=(i+set.length)%set.length;const s=set[at];W0=s[5];H0=s[6];pan.textContent='';node=crop(s);node.style.width=W0+'px';pan.append(node);const a=pan.clientWidth,b=pan.clientHeight;min=Math.min(a/W0,b/H0);const tall=H0/W0>2.2&&!(W0<700);max=Math.max(2,min*5);z=min;x=y=0;
 if(tall){z=Math.min(a/W0,1.2);x=y=0}else if(a<700&&W0>H0)z=Math.min(b/H0,.9);if(z<min)z=min;fence();if(z>min){x=Math.min(x,0);x=W0*z>a?0:x;y=H0*z>b?0:y}put2();$('#vsize').textContent=z>min*1.05?'Whole':'Closer';$('#vcap').textContent=s[7]+(set.length>1?` (${at+1} of ${set.length})`:'')}
function look(S,i){back=document.activeElement;set=S;V.hidden=false;document.documentElement.style.overflow='hidden';show(i);$('#vclose').focus({preventScroll:true})}
const shut=()=>{V.hidden=true;pan.textContent='';node=null;pt.clear();document.documentElement.style.overflow='';back&&back.focus({preventScroll:true})};
V.addEventListener('click',e=>{const v=e.target.closest('[data-v]')?.dataset.v;if(v=='close')shut();if(v=='prev')show(at-1);if(v=='next')show(at+1);if(v=='size')z>min*1.05?zoom(min,0,0):zoom(closer(),0,0)});
const mid=()=>{const q=[...pt.values()];return q.length>1?{x:(q[0].x+q[1].x)/2,y:(q[0].y+q[1].y)/2,d:Math.hypot(q[0].x-q[1].x,q[0].y-q[1].y)}:{x:q[0].x,y:q[0].y,d:0}};
pan.addEventListener('pointerdown',e=>{try{pan.setPointerCapture(e.pointerId)}catch(_){}pt.set(e.pointerId,{x:e.clientX,y:e.clientY});g0={...mid(),z,ox:x,oy:y};if(pt.size==1)down={x:e.clientX,y:e.clientY,t:e.timeStamp,fit:W0*z<=pan.clientWidth+1};else down=null});
pan.addEventListener('pointermove',e=>{if(!pt.has(e.pointerId)||!node)return;pt.set(e.pointerId,{x:e.clientX,y:e.clientY});const m=mid();if(pt.size>1&&g0.d){const n=Math.min(max,Math.max(min,g0.z*m.d/g0.d));x=m.x-(g0.x-g0.ox)*n/g0.z;y=m.y-(g0.y-g0.oy)*n/g0.z;z=n}else{x=g0.ox+m.x-g0.x;y=g0.oy+m.y-g0.y}const fx=x;fence();if(down&&down.fit&&pt.size==1)x=fx;put2();$('#vsize').textContent=z>min*1.05?'Whole':'Closer'});
const up=e=>{if(!pt.delete(e.pointerId)||!node)return;if(pt.size){g0={...mid(),z,ox:x,oy:y};return}if(down&&e.type=='pointerup'){const dx=e.clientX-down.x,dy=e.clientY-down.y;if(down.fit&&Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5&&set.length>1){show(at+(dx<0?1:-1));down=null;return}if(Math.hypot(dx,dy)<8){if(e.timeStamp-tap<320){z>min*1.05?zoom(min,0,0):zoom(closer(),e.clientX,e.clientY);tap=0}else tap=e.timeStamp}}fence();put2();down=null};
pan.addEventListener('pointerup',up);pan.addEventListener('pointercancel',up);
pan.addEventListener('wheel',e=>{e.preventDefault();if(!node)return;zoom(z*Math.exp(-e.deltaY*(e.ctrlKey?.01:.0016)),e.clientX,e.clientY)},{passive:false});
addEventListener('resize',()=>{if(!V.hidden)show(at)});

/* the working pages and the films */
const PR=$('#press'),pbox=$('#pbox');let fit=null; // the walk's page is drawn at one size, so it is scaled to the room there is
addEventListener('resize',()=>fit&&!PR.hidden&&fit());
function open(f,name){back=document.activeElement;PR.hidden=false;document.documentElement.style.overflow='hidden';$('#pname').textContent=name;pbox.textContent='';pbox.append(el('p','','Opening'));if(f.startsWith('film')){const v=el('video');v.controls=v.playsInline=v.loop=v.muted=true;v.src='press/'+f+'.mp4';pbox.append(v);v.play?.().catch(()=>{})}else{const i=el('iframe'),[a,h]=f.split('#');i.title=name;i.allow='clipboard-write; fullscreen';i.src='press/'+a+'.html'+(h?'#'+h:'');pbox.append(i);if(a=='walk'){fit=()=>{const W=pbox.clientWidth,H=pbox.clientHeight,[w,h]=innerWidth>899?[1707,842]:[390,844],z=Math.min(W/w,H/h);i.style.cssText=`width:${w}px;height:${h}px;inset:0 auto auto ${(W-w*z)/2}px;transform-origin:0 0;transform:scale(${z})`};fit()}}$('#pclose').focus({preventScroll:true})}
$('#pclose').onclick=()=>{PR.hidden=true;fit=null;pbox.textContent='';document.documentElement.style.overflow='';back&&back.focus({preventScroll:true})};

$('#all').onclick=()=>draw('');
addEventListener('keydown',e=>{if(!PR.hidden){if(e.key=='Escape')$('#pclose').click();return}if(!V.hidden){if(e.key=='Escape')shut();if(e.key=='ArrowLeft')show(at-1);if(e.key=='ArrowRight')show(at+1);return}if(/TEXTAREA|INPUT/.test(e.target.tagName)||e.metaKey||e.ctrlKey||e.altKey||!byId[cur])return;if(e.key=='ArrowLeft')go(-1);if(e.key=='ArrowRight')go(1)});
const fromHash=()=>{const h=location.hash.slice(1);return h=='end'||byId[h]?h:''};
addEventListener('hashchange',()=>{const h=fromHash();if(h!=cur)draw(h)});
const h0=fromHash();draw(h0,true);if(h0)moved=true;state();
}
