"""Round 12 of the walk: makes src.html from round 11's, one change at a time, so the difference can be read. python3 mk12.py"""
import os
H=os.path.dirname(os.path.abspath(__file__)); s=open(H+'/../round-11/src.html').read()
def r(a,b,n=1):
    global s
    assert s.count(a)>=1,a[:90]; s=s.replace(a,b) if n==0 else s.replace(a,b,n)

# ---- the pages: the photos to pick from, and the six he had not seen
r("['pest','Which one','A'],","['pest','Which one','A'],['one','The one','A'],['names','Something else','A'],['photo','Photo','A'],")
r("['move','The move','A'],['week','The list','A'],","['move','The move','A'],['ways','Other ways','A'],['week','The list','A'],['add','Add one','A'],['endA','House A done','A'],")
r("['moveB','The move','B'],['lab','Lab result','A']]","['moveB','The move','B'],['waysB','Other ways','B'],['endB','House B done','B'],['lab','Lab result','A'],['figs','Figures','A']]")
r("lab:null,spot:''}","lab:null,fig:[0,0,0],spot:'',place:[],shots:0,way:'more',wayB:'wide',own:[],say:'',over:{}}")
r("'worked','move','week'],B:['cuke','pepper','leak','leakat','moveB']},SUB={pest:'fresh',much:'pest',where:'much',lab:'open',home:'home'}",
  "'worked','move','week','endA'],B:['cuke','pepper','leak','leakat','moveB','endB']},SUB={pest:'fresh',one:'pest',names:'pest',photo:'fresh',much:'one',where:'much',lab:'open',figs:'lab',ways:'move',waysB:'moveB',add:'week',home:'home'}")
r("function prev(){const n=PAGES[at][0];","function prev(){const n=PAGES[at][0];if(n==='where'&&S.pest==='photo')return'photo';if(n==='much'&&S.pest>3)return'names';")
r("if(n==='pest')return to('much');if(n==='much')","if(n==='pest')return to('names');if(n==='one'||n==='names')return to('much');if(n==='figs')return to('lab','bwd');if(n==='ways'||n==='waysB')return to(n==='ways'?'move':'moveB','bwd');if(n==='add'){if(S.say)S.own.push(S.say);S.say='';return to('week','bwd')}if(n==='endB'){S.over.B=1;return to('home','bwd')}if(n==='much')")
r("S.found.push(S.pest??0);","S.found.push(S.pest??0);S.place.push({p:S.pest??0,at:S.at.map(a=>({...a}))});S.shots=0;")
r("if(!L[i]){shut=true;return to('home','bwd')}to(L[i])}","if(L[i]==='leakat')S.at=[];if(n==='leakat')S.leakAt=S.at.map(a=>({...a}));if(L[i]==='endA')S.over.A=1;to(L[i])}")

# ---- 10. movement: the photo and its words slide across, on and back; the header, the bar and the key stay where they are
r("function paper(h){const o=calm?null:$('.pg>.ph'),row=","let OLD=null;function paper(h){OLD=way&&!calm?$('#app>.pg:not(.was)'):null;const o=null,row=")
r("function draw(){hush();","function draw(){hush();paint_();if(OLD){const o=OLD,e=$('#app>.pg');OLD=null;o.className='pg was '+way;o.style.cssText=`position:absolute;left:0;right:0;top:${e.offsetTop}px;height:${e.offsetHeight}px`;$('#app').append(o);setTimeout(()=>o.remove(),310)}}\nfunction paint_(){")
r("const own=$('.sh'),lay=()=>{if(!own.isConnected)return;","const own=$('.sh'),lay=()=>{if(!own.isConnected||own.closest('.was'))return;")
r("new ResizeObserver(()=>rail.isConnected&&lay()).observe(ph)","new ResizeObserver(()=>rail.isConnected&&!rail.closest('.was')&&lay()).observe(ph)")

# ---- 5. the red end; and a bar with nothing chosen reads as words to press
r('<div class="lb"></div><div class="hn">','<i class="hl"></i><div class="lb"></div><div class="hn">')
r("A.innerHTML=(o.multi?","const HL=$('.hl',rail),RED=/^#ea/.test((TT||[]).at(-1)||'');HL.style.display=RED?'':'none';HL.style.left=L0[n-1]-30+'px';\n    A.innerHTML=(o.multi?")
r(".join(''):'')+m;B.innerHTML=m;",".join(''):o.words.map((w,j)=>`<div class=\"pt\" style=\"left:${L0[j]+2}px;width:${Q[j]-4}px\"></div>`).join(''))+m;B.innerHTML=m;")
r("hn.style.transform=`translateX(${l}px)`;","hn.style.transform=`translateX(${l}px)`;$('.hl',rail).style.opacity=off?0:clamp(v-(n-2),0,1);")
r(":un?'Press or slide':'Next'",":un?'Press a word above':'Next'")

r('<div class="rail n${n} new ','<div class="rail n${n} new ${o.multi||(i==null&&o.def==null)?\'none\':\'\'} ')
r("w.style.maxHeight=t-76-12+'px',w.style.height=t-76-12+'px'","w.style.maxHeight=w.style.height=t-70+'px'")
# ---- 6. the three stems stand in one bar; the reading has the white pill
r('<label class="gl" data-p="${j}">','<label data-p="${j}">')

# ---- 8. what the dots are
r(".join('')}</svg></div>`,words:['A few','Patches','Most of it']",".join('')}</svg><p>Each dot is a plant</p></div>`,words:['A few','Patches','Most of it']")
r("photo:`<div class=\"reel\"><img src=\"${IMG[Z[0]]}\" alt=\"\"></div><div class=\"pl gl ab\"","photo:`${Z[0]?`<div class=\"reel\"><img src=\"${IMG[Z[0]]}\" alt=\"\"></div>`:BG()}<div class=\"pl gl ab\"")

# ---- a line under the answer is never cut on a narrow phone
r("function plain(o){","const fit=()=>$$('.tx p,.tx small').forEach(p=>{p.style.cssText='';for(let k=100;p.scrollWidth>p.clientWidth&&k>78;k-=4)p.style.cssText=`font-stretch:${k}%`+(k<88?';font-size:16px':'')});\nfunction plain(o){")
r("$('.tx p').innerHTML=h[1];","$('.tx p').innerHTML=h[1];fit();")
r("$('.tx p').textContent=T?T[1]:un?o.ask[1]:o.say[h];","$('.tx p').textContent=T?T[1]:un?o.ask[1]:o.say[h];fit();")
# ---- 2. the soil: the arm comes in from the edge of the screen
r("map(n=>whole(n,'124%','64px','#cfdad1'))","map(n=>`<div style=\"background:#cfdad1\"><img class=\"wd arm\" src=\"${IMG[n]}\" alt=\"\"></div>`)")

r('<button class="k" data-n></button></div></div>`);\n  $(\'[data-n]\').onclick=()=>{if(performance.now()-t0>300)next()};\n  const own','<button class="k ${o.soft?\'w sf\':\'\'}" data-n></button></div></div>`);\n  $(\'[data-n]\').onclick=()=>{if(performance.now()-t0>300)next()};\n  const own')
# ---- 4. which pest: its four photos, asked once. A pressed photo grows into the page, with the bar to change it
r("['whitefly','Whitefly','White flies that lift when you brush by.']];","['whitefly','Whitefly','White flies that lift when you brush by.'],['','Russet mites'],['','Leaf miners'],['','Caterpillars']];const nameOf=p=>p==='photo'?'Your photos':PE[p][1];")
r("function pest(){page({stage:2,q:'Which one do you see?'","""function pest(){plain({stage:2,q:'Press the one you see',flat:1,photo:`<div class="mz">${PE.slice(0,4).map((p,i)=>`<button data-p="${i}"><img src="${IMG[p[0]]}" alt=""><b>${p[1]}</b></button>`).join('')}</div>`,head:()=>['Which pest?','The photo opens large.','Something else'],soft:1,left:'<button class="k w" data-ph>Photo</button>'});
  $('[data-ph]').onclick=()=>to('photo');$$('[data-p]').forEach(b=>b.onclick=()=>{if(performance.now()-t0<300)return;const q=b.getBoundingClientRect(),g=$('.pg').getBoundingClientRect();S.pest=+b.dataset.p;to('one','grow');const e=$('#app>.pg').style;e.setProperty('--a',`${q.top-g.top}px ${g.right-q.right}px ${g.bottom-q.bottom}px ${q.left-g.left}px`)})}
function one(){const PQ=PE.slice(0,4);page({stage:2,q:'You see'""")
r("photo:`<div class=\"reel\">${PE.map(p=>`<img","photo:`<div class=\"reel\">${PQ.map(p=>`<img")
r("words:PE.map(p=>p[1]),say:PE.map(p=>p[2]),val:S.pest,ask:['Which pest?','Slide the photo to look at each.'],put:v=>S.pest=v,step:300,flip:true,left:'<button class=\"k w\">Other</button>',","words:PQ.map(p=>p[1]),say:PQ.map(p=>p[2]),val:S.pest>3?0:S.pest??0,put:v=>S.pest=v,step:300,flip:true,")

# ---- anything new: the photos start under the header, and Photo opens
r("S.found.map(f=>PE[f][1]).join(', ')+' added.'","S.found.map(nameOf).join(', ')+' added.'")
r("left:'<button class=\"k w\">Photo</button>'});\n  $$('[data-g]')","left:'<button class=\"k w\" data-ph>Photo</button>'});\n  $('[data-ph]').onclick=()=>to('photo');$$('[data-g]')")

# ---- 1. where: a round mark, and the name steps out of its way
r("const PIN=(c,g)=>`<svg viewBox=\"0 0 56 70\"><path d=\"M28 68C22 58 5 45 5 27a23 23 0 0 1 46 0c0 18-17 31-23 41z\" fill=\"${c}\" stroke=\"#fff\" stroke-width=\"4\"/>${g}</svg>`","const PIN=(c,g)=>`<svg viewBox=\"0 0 56 56\"><circle cx=\"28\" cy=\"28\" r=\"25\" fill=\"${c}\" stroke=\"#fff\" stroke-width=\"5\"/>${g}</svg>`")
r('<path d="M18.500 28l7 7 13-14"','<path d="M17.500 28.500l7.500 7.500 14-15"')
r("${v[0].replace(' ','<br>')}</span>","<em>${v[0].replace(' ','<br>')}</em></span>")
r("PE[S.pest??0][1]+'. Where is it?'","nameOf(S.pest??0)+'. Where is it?'")
r("`Last one: bed ${L.b}, ${sortOf(h,L.b,L.f)}. Press a pin to undo.`","'Press a mark to take it off.'")
r("leak?'The blue dot is the meter that rose.':'Anywhere on your beds.','Press a bed',true]","leak?'The blue dot is the meter that rose.':'Anywhere on your beds.','Press a bed above',true]")
r("if(p)p.innerHTML=on.map(","step_();if(p)p.innerHTML=on.map(")
r("class=\"${a.new?'dropn':''}\"","class=\"${a.new?'dropn':''} ${a.sm?'sm':''}\"")
r("style=\"left:${B.find(b=>b[0]===a.b)[1]*100}%;top:${(1-a.f)*100}%\"","style=\"left:calc(${B.find(b=>b[0]===a.b)[1]*100}% + ${a.dx||0}px);top:${(1-a.f)*100}%\"")
r("  let D=null;const at_=","""  /** Each name keeps clear of the marks in its piece: up or down where there is room, else name left and mark right. */
  function step_(){on.forEach(a=>a.dx=a.sm=0);$$('.bd').forEach(bd=>{const H=$('.bx').clientHeight,W=bd.clientWidth;[...bd.children].forEach(sp=>{const e=sp.firstChild,y0=sp.offsetTop,h=sp.offsetHeight;e.style.cssText='';for(let k=16.5;(e.offsetWidth>W-8||e.offsetHeight>h-2)&&k>=13;k-=.5)e.style.cssText=`font-size:${k}px;line-height:1.08`;
    const nh=e.offsetHeight,M=on.filter(a=>a.b==bd.dataset.bed&&(1-a.f)*H>=y0-1&&(1-a.f)*H<=y0+h+1);if(!M.length)return;const ok=c=>M.every(a=>Math.abs((1-a.f)*H-y0-c)>=nh/2+17),mid=h/2;let c=null;for(let d=0;d<=mid-nh/2-3&&c==null;d+=2)c=ok(mid-d)?mid-d:ok(mid+d)?mid+d:null;
    if(c!=null)e.style.transform=`translateY(${c-mid}px)`;else{e.style.fontSize=(h<60?14:15)+'px';e.style.transform=`translateX(${-(W-e.offsetWidth)/2+4}px)`;M.forEach(a=>{a.dx=Math.max(W/2-15,e.offsetWidth+21-W/2);a.sm=1})}})})}
  let D=null;const at_=""")
r("e.clientY>q.top+(1-a.f)*q.height-72&&e.clientY<q.top+(1-a.f)*q.height+14)","Math.abs(e.clientY-q.top-(1-a.f)*q.height)<24)")
r("/* a pin's head stands above its spot, so that is where a thumb aims to take it off */","/* a press on a mark takes it off */")

# ---- 3. what got done: the jobs fill the page; a done one folds to a line
r("const JOB=[['Lower the plants','Full size and cherry'],['Take off the moldy leaves','Leaf mold, bed 3'],['Fix the door latch','Yours, added June 21']];","const JOB=[['Lower the plants','Full size and cherry','houseA'],['Take off the moldy leaves','Leaf mold, bed 3','mold'],['Fix the door latch','Yours, added June 21','']];")
r("over:`<div class=\"rows\">${JOB.map(","over:`<div class=\"rows jobs\">${JOB.map(")
r("<small>${j[1]}</small></span></button>`","<small>${j[1]}</small></span>${j[2]?`<img src=\"${IMG[j[2]]}\" alt=\"\">`:`<i class=\"me\">${PEN}</i>`}</button>`")
r("$$('[data-t]').forEach(b=>b.onclick=()=>{const i=+b.dataset.t,","let tl=0;$$('[data-t]').forEach(b=>b.onclick=()=>{if(performance.now()-tl<320)return;tl=performance.now();const i=+b.dataset.t,")

# ---- the move, other ways, the list, one of his own, the end of a house
r("function move(k){const b=k==='cuke',z=S.look[k]??(b?1:3);const T=b?['Warmer days','3 °F warmer for three days, then back.','Cucumbers, lean two Mondays running']:['More fruit','Leave 5 on each new cluster, not 4.','Full size, lush two Mondays running'];","""/* the ways and their reasons are round 7's (../../water-and-steering/walk-round-7/rules.js), for June 28 in the drawing */
const WAYS={A:{q:'To bring the full size back to balanced',yes:[['more','More fruit','Leave 5 on each new cluster, not 4.','More fruit pulls sugar from the leaves.','Leave 5 fruit on each new cluster'],['leaf','Fewer leaves','Take 2 extra a plant, this week only.','It costs the plant some growth.','Take 2 extra leaves a plant'],['feed','Stronger feed','One step up at the next fill.','The cherries get it too.','Mix the feed one step stronger']],no:[['Warmer days','The house already hits 88 °F.'],['Drier beds','Last week’s move, and it didn’t work.']]},
 B:{q:'To bring the cucumbers back to balanced',yes:[['wide','Warmer days','3 °F warmer for three days, then back.','Day and night may be too close.','']],no:[['Pick smaller','Last week’s move, and it didn’t work.']]}};
const wayOf=h=>WAYS[h].yes.find(w=>w[0]===(h==='A'?S.way:S.wayB));
/** The bar stood on end: one white pill, it glides to the row pressed. */
function stand(o){let i=o.val;const show=plain({stage:o.stage,q:o.q,photo:BG(),over:`<div class="rows st"><div><div class="tr"><i class="hs_"></i>${o.rows.map((w,j)=>`<button data-w="${j}"><b>${w[0]}</b>${w[1]?`<small>${w[1]}</small>`:''}</button>`).join('')}</div>${o.no?`<div class="no"><em>Not this week</em>${o.no.map(w=>`<p><b>${w[0]}</b><small>${w[1]}</small></p>`).join('')}</div>`:''}</div></div>`,head:()=>o.head(i),left:o.left,lay:pos});
  function pos(){const p=$('.hs_'),b=i==null?null:$(`[data-w="${i}"]`);p.style.opacity=b?1:0;if(b){p.style.transform=`translateY(${b.offsetTop}px)`;p.style.height=b.offsetHeight+'px'}$$('[data-w]').forEach((e,j)=>e.classList.toggle('on',j===i))}
  $$('[data-w]').forEach(b=>b.onclick=()=>{i=+b.dataset.w;o.put(i);if(navigator.vibrate)navigator.vibrate(8);pos();show()});pos()}
function ways(h){const L=WAYS[h];stand({stage:4,q:L.q,val:L.yes.indexOf(wayOf(h)),rows:L.yes.map(w=>[w[1],w[2]]),no:L.no,put:j=>{h==='A'?S.way=L.yes[j][0]:S.wayB=L.yes[j][0]},head:i=>[L.yes[i][1],L.yes[i][3],'Use this']})}
function names(){stand({stage:2,q:'Other pests in tomatoes',val:S.pest>3?S.pest-4:null,rows:PE.slice(4).map(p=>[p[1]]),put:j=>S.pest=j+4,head:i=>i==null?['Something else','Press its name, or take a photo.','Press a name above',true]:[PE[i+4][1],'Next: how much of it.','Next'],left:'<button class="k w" data-ph>Photo</button>'});$('[data-ph]').onclick=()=>to('photo')}
/** Three photos of a thing he can't name. In the drawing the view and the photos are one still. */
const SHOT=[['Close up','Fill the frame.','scale(2.5)'],['Whole leaf','From an arm’s length.','none'],['Underneath','Turn the leaf over.','scale(-1.3,1.3)']];
function photo(){const n=()=>S.shots,view=i=>`<img src="${IMG.uleaf}" alt="" style="transform:${SHOT[i][2]}">`;let P;
  const cells=()=>SHOT.map((q,i)=>`<button data-s="${i}" class="${i===n()?'cur':''}"><span>${i<n()?view(i)+`<i>${TK}</i>`:''}</span><b>${q[0]}</b></button>`).join('');
  P=plain({stage:2,q:'Something you can’t name',photo:`<div class="cam">${view(Math.min(n(),2))}</div><div class="trio ab">${cells()}</div>`,head:()=>n()<3?[SHOT[n()][0],SHOT[n()][1],`Take photo ${n()+1}`]:['3 photos','You can name it later.','Next'],left:'<button class="k w" data-ok>That’s all</button>',lay(t){$('.trio').style.bottom=$('.pg').clientHeight-t+18+'px'}});
  const re=()=>{$('.cam').innerHTML=view(Math.min(n(),2));$('.trio').innerHTML=cells();$('[data-ok]').style.display=n()&&n()<3?'':'none';$$('[data-s]').forEach(b=>b.onclick=()=>{if(+b.dataset.s<n()){S.shots=+b.dataset.s;re()}});P()},on=()=>{S.pest='photo';S.at=[];to('where')};
  $('[data-n]').onclick=()=>{if(performance.now()-t0<300)return;if(n()<3){S.shots++;if(navigator.vibrate)navigator.vibrate(12);re()}else on()};$('[data-ok]').onclick=on;re()}
function jobsA(){const w=wayOf('A');return[['look',w[4],'This week’s move'],...(S.done.includes(1)?[]:[['mold','Take off the moldy leaves','Bed 3. Not done last week']]),['moist','Reseat the soil meter','Bed 3'],...S.found.slice(0,1).map(f=>f==='photo'?['uleaf','Name what’s in the photos',S.spot]:[PE[f][0]||'t_leaves','Treat the '+PE[f][1].toLowerCase(),S.spot||'Added today']),...(S.done.includes(2)?[]:[['','Fix the door latch','Yours']]),...S.own.map(t=>['',t,'Yours'])]}
const pic_=j=>j[0]==='look'?`<img src="${thumb('look',9)}" alt="">`:j[0]?`<img src="${IMG[j[0]]}" alt="">`:`<i class="me">${PEN}</i>`,PEN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19l1-4.500L16.500 4a2 2 0 0 1 3 3L9 17.500z"/></svg>';
/** One of his own: he says it, or types it, on the line where it will stand. */
function add(){const J=jobsA();let state=Ear?'on':'no',tries=0;const P=plain({stage:4,q:'A job of your own in House A',photo:BG(),over:`<div class="rows slim">${J.map(j=>`<div>${pic_(j)}<b>${j[1]}</b></div>`).join('')}<label class="nw"><i class="me">${PEN}</i><input maxlength="90" autocomplete="off" aria-label="Your job" placeholder="Your job"></label></div>`,left:`<button class="mic" aria-label="Talk">${MIC}</button>`,
   head:()=>S.say?['Add this?','It goes on Today with the others.','Add it']:[state==='on'?'Say the job':'Type the job',state==='on'?'Or press the white line and type.':'Press the white line.','Back to the list']});
  const f=$('.nw input'),m=$('.mic'),re=()=>{if(f.value!==S.say)f.value=S.say;m.classList.toggle('live',state==='on'&&!!ear&&!S.say);P()};f.value=S.say;f.oninput=()=>{S.say=f.value.trim();P()};f.onfocus=()=>{hush();re()};
  window.sayJob=t=>{S.say=t[0].toUpperCase()+t.slice(1);hush();re()};
  function listen(){if(!Ear)return;hush();const r=new Ear();ear=r;r.lang='en-US';r.onresult=e=>sayJob([...e.results].map(x=>x[0].transcript).join(' '));r.onerror=e=>{if(/not-allowed|audio-capture/.test(e.error)){hush();state='no';re()}};r.onend=()=>{if(ear!==r)return;if($('.nw')&&!S.say&&++tries<20)listen();else{ear=null;re()}};try{r.start()}catch(_){}re()}
  m.onclick=()=>{S.say='';state=Ear?'on':'no';tries=0;Ear?listen():f.focus();re()};re();if(!S.say)listen()}
/** The house is walked: how the plants stood, the move, and what is asked again, by number on his beds. */
function end(h){const A=h==='A',w=wayOf(h),J=A?jobsA().length:0,W=x=>W5[x??2],I=[];if(A&&S.open!==0)I.push(['Leaf mold','Bed 3, halfway down',[{b:3,f:.5}]]);S.place.forEach(p=>A&&I.push([nameOf(p.p),p.at.length===1?`Bed ${p.at[0].b}, ${low1(placeOf(p.at[0].f))}`:`${p.at.length} spots`,p.at]));if(!A&&S.leakAt?.length)I.push(['Leak',`Bed ${S.leakAt[0].b}, ${low1(placeOf(S.leakAt[0].f))}`,S.leakAt]);
  const F=A?[['Full size',W(S.look.full??3)],['Cherry',W(S.look.cherry)],['The move',w[1]]]:[['Cucumbers',W(S.look.cuke??1)],['Peppers',W(S.look.pepper)],['The move',w[1]]];
  plain({stage:4,done:1,q:'Monday, June 28',photo:BG(),over:`<div class="rows fin"><div><div class="f3">${F.map(f=>`<p><small>${f[0]}</small><b>${f[1]}</b></p>`).join('')}</div><div class="mini ${I.length<2?'tall':''}"><div>${BEDS[h].map(b=>`<div class="mb" style="left:${b[1]*100}%"><div>${b[2].map(v=>`<span style="flex:${v[1]};background:${v[2]}"></span>`).join('')}${I.map((it,k)=>it[2].filter(a=>a.b===b[0]).map(a=>`<i style="top:${(1-a.f)*100}%">${k+1}</i>`).join('')).join('')}</div><b>Bed ${b[0]}</b></div>`).join('')}</div></div>${I.length?`<em>${A?'Asked again next Monday':'To fix this week'}</em>${I.map((it,k)=>`<p class="li"><i>${k+1}</i><span><b>${it[0]}</b><small>${it[1]}</small></span></p>`).join('')}`:'<em>Nothing to ask again.</em>'}</div></div>`,
   head:()=>[`House ${h} done`,A?`${J} jobs are on Today.`:'Nothing is sent until you approve the week.',A?'Walk House B':'Finish the walk'],left:'<button class="k w" data-ch>Change</button>'});
  $('[data-ch]').onclick=()=>to(A?'full':'cuke','bwd');if(A){const k=$('[data-n]');k.dataset.h='B';k.onclick=()=>{if(performance.now()-t0>300)to('cuke')}}}
const low1=t=>t[0].toLowerCase()+t.slice(1);
/** The report's own three figures, on the phone's number keys. */
function figs(){const g=S.fig,on=()=>g[0]&&g[1]&&g[2]>g[1],rd=()=>g[0]<g[1]?0:g[0]>g[2]?2:1,TX=['Low','In range','High'];const P=plain({stage:2,q:'Potassium on the report, percent',photo:`<div class="reel">${whole('kdef','112%','58px','#e3e5e1')}</div><div class="slots ab">${['Your sample','Range from','Range to'].map((t,j)=>`<label data-p="${j}"><small>${t}</small><b>${g[j]||''}</b><input inputmode="decimal" autocomplete="off" aria-label="${t}"></label>`).join('')}</div>`,head:()=>on()?[TX[rd()],'Read from your three figures.','Use it']:['Three figures','Press a box and type it.','Leave them out'],lay(t){$('.slots').style.bottom=$('.pg').clientHeight-t+18+'px'}});
  const re=()=>{$$('.slots label').forEach((l,j)=>{$('b',l).textContent=g[j]||'';l.classList.toggle('mid',on()?j===0:j===g.findIndex(v=>!v))});if(on())S.lab=rd();P()};
  $$('.slots label').forEach((l,j)=>{const f=$('input',l);f.onfocus=()=>{f.value='';l.classList.add('typ')};f.onblur=()=>{l.classList.remove('typ');const v=parseFloat(f.value);if(v>0)g[j]=v;f.value='';re()};f.onkeydown=e=>{if(e.key==='Enter')f.blur()}});re()}
function move(k){const b=k==='cuke',z=S.look[k]??(b?1:3),w=wayOf(b?'B':'A');const T=[w[1],w[2],b?'Cucumbers, lean two Mondays running':'Full size, lush two Mondays running'];""")
r("left:'<button class=\"k w\">Other ways</button>',lay(t){$('.ph').H=t+70;","left:'<button class=\"k w\" data-ow>Other ways</button>',lay(t){$('.ph').H=t+70;")
r("$('.now').style.bottom=$('.pg').clientHeight-t+26+'px'}})}","$('.now').style.bottom=$('.pg').clientHeight-t+26+'px'}});$('[data-ow]').onclick=()=>to(b?'waysB':'ways')}")
i=s.index("function week(){"); j=s.index("function thumb(")
s=s[:i]+"""function week(){const J=jobsA();plain({stage:4,q:'This week in House A',photo:BG(),over:`<div class="rows">${J.map(j=>`<div>${pic_(j)}<span><b>${j[1]}</b><small>${j[2]}</small></span></div>`).join('')}</div>`,head:()=>[`${J.length} jobs`,'They go on Today when you finish.','Finish House A'],left:'<button class="k w" data-add>Add one</button>'});$('[data-add]').onclick=()=>to('add')}
"""+s[j:]
# ---- the lab result: Figures opens
r("left:'<button class=\"k w\">Figures</button>',paint:()=>{}})}","left:'<button class=\"k w\" data-f>Figures</button>',wire(){$('[data-f]').onclick=()=>to('figs')},paint:()=>{}})}")
# ---- the start: one dark key, on the house that is next; what is waiting in each
i=s.index("function home(){"); j=s.index("function draw(){")
s=s[:i]+"""function home(){const nx=S.over.A?'B':'A',J=S.over.A?jobsA().length:0,h=(k,a,b)=>`<section data-h="${k}"><img src="${IMG['house'+k]}" alt=""><div><b>House ${k}</b><p>${S.over[k]?(k==='A'?`Walked today. ${J} jobs on Today.`:'Walked today.'):a}</p>${S.over[k]?'':`<p>${b}</p>`}<button class="k ${k===nx&&!S.over[k]?'':'w'}">${S.over[k]?'Change an answer':'Walk House '+k}</button></div></section>`;
  paper(`<div class="ph" style="cursor:default"><div class="hs">${h('A','Leaf mold in bed 3 is still open.','Also today: midday, and soil in bed 3.')}${h('B','No problems open.','Also today: a leak check in bed 2.')}</div></div><div class="hd st_"><div class="wh gl">Walk<i>Monday, June 28</i></div><button class="rd gl sc" aria-label="Scout">${CREST}</button><button class="rd gl" aria-label="Close">${X_}</button></div>`);
  $$('[data-h]').forEach(e=>e.onclick=()=>{if(performance.now()-t0>300)to(e.dataset.h==='A'?'full':'cuke')})}
"""+s[j:]
r("fresh,pest,much,","fresh,pest,one,names,photo,much,")
r("move:()=>move('full'),week,","move:()=>move('full'),ways:()=>ways('A'),waysB:()=>ways('B'),week,add,endA:()=>end('A'),endB:()=>end('B'),figs,")
# a finished house says Done over its five parts
r("const HEAD=st=>","const HEAD=(st,dn)=>"); r("['Plants','Water','Problems','Jobs','The move'][st]}</i>","dn?'Done':['Plants','Water','Problems','Jobs','The move'][st]}</i>"); r("${HEAD(o.stage)}${o.over||''}","${HEAD(o.stage,o.done)}${o.over||''}")
r('<title>Walk, round 9</title>','<title>Walk, round 12</title>')

r('</style>','''/* ==== round 12 ==== */
/* on and back: the photo and its words slide across; header, bar and key stay */
#app>.pg{z-index:1}#app>.pg.was{z-index:0;pointer-events:none;animation:none}.was .hd,.was .rail,.was .ft{visibility:hidden}
@media(prefers-reduced-motion:no-preference){.fwd .tx,.fwd .ab,.fwd .rows>*,.bwd .tx,.bwd .ab,.bwd .rows>*{animation:none}
.pg.fwd:not(.was)>.ph,.pg.fwd:not(.was)>.rows,.pg.fwd:not(.was)>.bn,.pg.fwd:not(.was)>.dr,.pg.fwd:not(.was) .tx{animation:sR .3s cubic-bezier(.25,.8,.3,1) both}.pg.bwd:not(.was)>.ph,.pg.bwd:not(.was)>.rows,.pg.bwd:not(.was)>.bn,.pg.bwd:not(.was)>.dr,.pg.bwd:not(.was) .tx{animation:sL .3s cubic-bezier(.25,.8,.3,1) both}
.was.fwd>.ph,.was.fwd>.rows,.was.fwd>.bn,.was.fwd>.dr,.was.fwd .tx{animation:oL .3s cubic-bezier(.25,.8,.3,1) both!important}.was.bwd>.ph,.was.bwd>.rows,.was.bwd>.bn,.was.bwd>.dr,.was.bwd .tx{animation:oR .3s cubic-bezier(.25,.8,.3,1) both!important}
@keyframes sR{from{translate:min(100vw,430px) 0}}@keyframes sL{from{translate:calc(-1*min(100vw,430px)) 0}}@keyframes oL{to{translate:calc(-1*min(100vw,430px)) 0}}@keyframes oR{to{translate:min(100vw,430px) 0}}
.pg.grow:not(.was)>.ph{animation:grow .3s cubic-bezier(.25,.8,.3,1) both}.pg.grow:not(.was) .tx,.pg.grow:not(.was) .rail{animation:fadein .3s both}@keyframes grow{from{clip-path:inset(var(--a,40% 30%) round 4px)}to{clip-path:inset(0 round 0)}}@keyframes fadein{from{opacity:0}}.was.grow .tx{visibility:hidden}
.rl.one b{animation:none}#app .rail.none.new{animation:none}}
/* solid white keys at the top, on every photo and on the map */
.gl{background:#fff;-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:0 1px 2px #14291f1f,0 6px 16px -4px #14291f33}
/* 5 */.hl{position:absolute;top:0;bottom:0;right:0;border-radius:0 24px 24px 0;background:#eef2ea;-webkit-mask:linear-gradient(90deg,#0000,#000 32px);mask:linear-gradient(90deg,#0000,#000 32px);opacity:0}
/* 4 */.pt{position:absolute;top:5px;bottom:5px;border-radius:19px;background:#ffffff8c;opacity:0;transition:opacity .2s}.none .pt{opacity:1}
#app .k:disabled{background:none;box-shadow:none;color:#2b4236;font-weight:500;font-size:17px}
/* 6 */#app .slots{gap:0;padding:5px;border-radius:28px;background:#dfe9da;box-shadow:0 1px 2px #14291f1f,0 6px 18px -8px #14291f4d}#app .slots label{border-radius:23px;height:82px;padding:9px 4px}#app .slots .cur,#app .slots .mid{background:#fff;box-shadow:0 0 0 .5px #14291f14,0 1px 2px #14291f1f,0 3px 8px -2px #14291f33}#app .slots small{color:#2b4236}#app .slots .typ input{border-radius:23px}
/* 8 */.pl p{margin-top:12px;text-align:center;font-weight:500;font-size:16px;line-height:18px;color:#1f362b}.pl{padding:16px 18px 13px}
/* 2 */.reel .arm{top:0;height:min(calc(var(--ph)*.96),137vw)}
/* 7 */.mz{top:76px;height:calc(var(--mh,100%) - 76px);border-radius:28px}.mz button:active img{transform:none}
/* 1 */.bd>span em{font-style:normal;transition:transform .16s;white-space:nowrap}.pins i{width:32px;height:32px;margin:-16px 0 0 -16px;filter:drop-shadow(0 2px 3px #14291f80)}.pins svg{width:32px;height:32px}.bd{overflow:visible}.bd>span{min-height:0}
/* 3 */.rows.jobs>button{flex:1 1 0;min-height:84px;max-height:214px;padding:0 0 0 14px;gap:12px;overflow:hidden;background:#fff;transition:flex-grow .3s cubic-bezier(.3,.7,.2,1),flex-basis .3s cubic-bezier(.3,.7,.2,1),min-height .3s}.rows.jobs span:nth-child(2){flex:1}.rows.jobs b{text-wrap:balance;font-size:20px;line-height:24px;letter-spacing:-.01em}.rows.jobs small{font-size:16px;text-wrap:balance;line-height:22px;margin-top:4px;max-height:44px;overflow:hidden;transition:max-height .3s,opacity .15s,margin .3s}.rows.jobs img{width:100px;height:100%;border-radius:0;align-self:stretch;transition:width .3s cubic-bezier(.3,.7,.2,1),opacity .2s}
.rows.jobs>.on{flex:0 0 64px;min-height:64px;background:#eef4ea}.rows.jobs>.on small{max-height:0;opacity:0;margin:0}.rows.jobs .me{width:100px;height:auto;align-self:stretch;border-radius:0;transition:width .3s cubic-bezier(.3,.7,.2,1),opacity .2s}.rows.jobs .me svg{width:34px;height:34px}.rows.jobs>.on img,.rows.jobs>.on .me{width:0;opacity:0}#app .k.w.sf{flex:1}.pins .sm{scale:.82}.rows.jobs>.on b{color:#2b4236}
/* lists */.rows{left:0;right:0;padding:0 16px 18px}.sg .hn{display:none}.pg.fwd>.ph::after,.pg.bwd>.ph::after{content:"";position:absolute;left:0;right:0;top:calc(var(--ph,100%) - 68px);bottom:0;border:solid var(--fog);border-width:0 3px}.me{flex:none;width:56px;height:56px;border-radius:18px;background:#dfe9da;display:grid;place-items:center}.me svg{width:26px;height:26px}
.rows.st>div,.rows.fin>div{display:block;padding:8px;background:#fff;border-radius:30px;min-height:0}
.tr{position:relative;background:#dfe9da;border-radius:24px;padding:5px}.tr button{position:relative;display:block;width:100%;min-height:72px;padding:12px 16px;border-radius:19px;text-align:left}.tr small{color:#2b4236!important}.tr .on b{color:var(--ink)}.hs_{position:absolute;left:5px;right:5px;top:0;border-radius:19px;background:#fff;box-shadow:0 0 0 .5px #14291f14,0 1px 2px #14291f1f,0 3px 8px -2px #14291f33;transition:transform .26s cubic-bezier(.25,.8,.3,1),height .26s}
.no{padding:14px 21px 8px}.no em,.fin em{display:block;font-style:normal;font-size:16px;line-height:20px;font-weight:600;color:#2b4236}.no p{padding:10px 0;border-top:1px solid #14291f1a}.no em+p{margin-top:10px}.no p b{font-size:17px;font-weight:500;line-height:21px}
.rows.slim{gap:6px}.rows.slim>*{min-height:58px;padding:6px 16px 6px 8px;border-radius:22px;gap:12px;background:#ffffffd9;box-shadow:none}.rows.slim b{font-size:17px;font-weight:500;line-height:20px;color:#2b4236}.rows.slim img,.rows.slim .me{width:44px;height:44px;border-radius:15px}.rows.slim .nw{background:#fff;min-height:72px;border-radius:24px;padding:8px 16px 8px 12px;box-shadow:0 0 0 .5px #14291f14,0 1px 2px #14291f1f,0 6px 16px -4px #14291f4d}.nw input{flex:1;min-width:0;border:0;outline:0;background:none;font:600 19px/24px IS,sans-serif;color:var(--ink);height:48px;padding:0;-webkit-user-select:text;user-select:text}.nw input::placeholder{color:#52645a;font-weight:500;opacity:1}
/* photo */.cam{position:absolute;inset:0 0 auto 0;height:calc(var(--mh,100%) + 80px);overflow:hidden}.cam img{width:100%;height:100%;object-fit:cover;object-position:26% 50%}.trio{position:absolute;left:14px;right:14px;z-index:2;display:grid;grid-template-columns:repeat(3,1fr);padding:5px;border-radius:28px;background:#dfe9da;box-shadow:0 1px 2px #14291f1f,0 6px 18px -8px #14291f4d}.trio button{border-radius:23px;padding:8px 6px 9px;pointer-events:auto}.trio .cur{background:#fff;box-shadow:0 0 0 .5px #14291f14,0 1px 2px #14291f1f,0 3px 8px -2px #14291f33}.trio span{display:block;position:relative;width:100%;height:64px;border-radius:16px;overflow:hidden;background:#c9d8c3}.trio .cur span{background:#e8efe4}.trio img{width:100%;height:100%;object-fit:cover}.trio i{position:absolute;right:5px;bottom:5px;width:24px;height:24px;border-radius:12px;background:#2f7d4f;display:grid;place-items:center}.trio i svg{width:15px;height:15px}.trio b{display:block;margin-top:7px;font-size:16px;line-height:19px;font-weight:500;font-stretch:94%}.trio .cur b{font-weight:600}
/* the end */.rows.fin>div{padding:16px}.f3{display:grid;grid-template-columns:auto auto auto;justify-content:space-between;gap:12px}.f3 small{margin:0;font-size:16px;color:#2b4236}.f3 b{font-size:19px;line-height:24px;letter-spacing:-.01em}.mini{margin:14px 0 16px;border-radius:18px;background:#2d4a34;padding:10px}.mini>div{position:relative;height:168px;border-radius:10px;background:#f4f6f1}.mini.tall>div{height:226px}.mb{position:absolute;top:10px;bottom:6px;width:21%;transform:translateX(-50%);display:flex;flex-direction:column}.mb>div{flex:1;position:relative;display:flex;flex-direction:column;gap:2px}.mb span{border-radius:3px}.mb b{font-size:15px;line-height:18px;text-align:center;margin-top:5px;font-weight:600}
.fin i{font-style:normal;flex:none;width:28px;height:28px;border-radius:14px;background:var(--ink);color:#fff;font-weight:600;font-size:16px;line-height:28px;text-align:center}.mb i{position:absolute;left:50%;margin:-14px 0 0 -14px;box-shadow:0 0 0 2.5px #fff}.li{display:flex;align-items:center;gap:12px;margin-top:10px}.li b{font-size:18px}.li small{margin:0;font-size:16px;color:#2b4236}
@media(max-width:380px){.li small,.f3 small{font-size:15px}.f3 b{font-size:17px}.trio b{font-size:15px}}
/* the start */.hs section::after{height:216px;background:linear-gradient(#f5f8f200 0,#f5f8f2d9 58px,#f5f8f2fa 92px,var(--fog) 112px)}#app .hs b{letter-spacing:-.035em;font-weight:600;line-height:48px}#app .hs p{font-weight:400;color:#2b4236;margin:0}#app .hs p+.k{margin-top:14px}#app .hs .k{height:60px}.hd.st_{grid-template-columns:1fr 52px 52px}.hd.st_ .wh{justify-self:start;height:52px;border-radius:26px;padding:16px 20px}
@media(max-height:700px){.rows.jobs b{font-size:17px;line-height:20px}.rows.jobs small{font-size:15px;line-height:18px;margin-top:2px}#app .hs b{line-height:38px}#app .hs .k{height:52px;border-radius:20px}#app .hs p+.k{margin-top:8px}.mini>div{height:130px}#app .slots label{height:68px}#app .slots .typ input{height:100%}.trio span{height:44px}}
</style>''')
open(H+'/src.html','w').write(s); print('src.html',len(s))
