C.tom[2]=4; // his price; 3.60 in the round 2 drawings was season revenue over all pounds, after the 10% he keeps
const DN=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],DT=[26,27,28,29,30,31,1];
const hm=(h,ap=1)=>{if(h==12)return'noon';const H=Math.floor(h),m=Math.round((h-H)*60);return`${H%12||12}${m?':'+String(m).padStart(2,'0'):''}${ap?H<12?' am':' pm':''}`};
const rg=([a,b])=>hm(a,(a<12)!=(b<12)&&b!=12||b==12)+' to '+hm(b);
const cap1=s=>s[0].toUpperCase()+s.slice(1),bef=n=>n==0?'the same day':n==1?'the day before':n+' days before';
const cd=(i,n)=>{const d=26+i-n;return DN[(i-n+14)%7]+' '+(d>31?d-31:d)};
const ev=d=>d.length==7?'Every day':'Every '+d.map(i=>DN[i]).join(', ');const and=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
const S0={d:[1,3,5],t:[[7.5,9],[10,11.5],[14,16]],by:12,n:1};
const AX=[5,21];
const dbar=(W,h,[a,z]=AX,st=2)=>{const x=v=>(v-a)/(z-a)*W;let o='';for(let v=a;v<=z;v++){if(v>a&&v<z)o+=`<i class="hr1" style="left:${x(v)}px"></i>`}let l='';for(let v=a+1;v<z;v+=st)l+=`<span class="ax1" style="left:${x(v)}px">${hm(v)}</span>`;return`<div class="dbw" style="width:${W}px;height:152px"><div class="db">${o}${h.b(x)}</div>${l}${h.l(x)}</div>`};
const times=(W,T,sel=-1,ax,st)=>dbar(W,{b:x=>T.map((t,i)=>`<i class="bl ${i==sel?'s':''}" style="left:${x(t[0])}px;width:${x(t[1])-x(t[0])}px"></i>`).join(''),l:x=>T.map(t=>`<span class="lb" style="left:${(x(t[0])+x(t[1]))/2}px">${rg(t)}</span>`).join('')},ax,st);
const cut=(W,by)=>dbar(W,{b:x=>by==null?'':`<i class="opn" style="width:${x(by)}px"></i><span class="tx" style="left:20px">Orders open</span><span class="tx" style="right:12px;color:var(--mut)">Closed</span><i class="kb" style="left:${x(by)}px"></i>`,l:x=>by==null?'':`<span class="lb" style="left:${x(by)}px">${cap1(hm(by))}</span>`});
const step=(t)=>`<span class="stp3"><i>${ico('minus',20,'#13241c',2.4)}</i><span>${t}</span><i>${ico('plus',20,'#13241c',2.4)}</i></span>`;
const fact=(l,b,x='')=>`<div class="fa"><small>${l}</small><b>${b}</b>${x}</div>`;
const BW=1263;
const week=(s,kp={})=>`<div class="wk7">${DN.map((d,i)=>{const on=s.d.includes(i);return`<div class="dc ${on?'on':''}"><b>${d} ${DT[i]}</b>${on&&s.by!=null?`<p>Orders close<u>${cd(i,s.n)}, ${hm(s.by)}</u></p>`:kp[i]?`<p class="kp">${kp[i]}</p>`:''}</div>`}).join('')}</div>`;
const X0=v=>24+32+332+(v-5)/16*BW;
const pop=t=>{const c=X0((t[0]+t[1])/2);return`<div class="pop" style="left:${c-200}px;top:567px;--p:200px"><span>From ${step(hm(t[0]))}</span><span>To ${step(hm(t[1]))}</span><span class="ky o">Remove</span></div>`};
const okS=`<span class="ok"><span class="dt" style="width:22px;height:22px">${ico('tick',14,'#fff',3.4)}</span>Saved</span>`;
const hdL=r=>`<div class="vw hd"><span class="bk">${ico('l',18)}Orders</span><span class="day">Deliveries</span><span class="g1"></span>${r}</div>`;
const lapP=(s,o={})=>{const no=!s.d.length,D=no?'dim':'';return frame(1707,842,`${o.ns?bar2({on:'Harvest'}).replace(/<span class="dt">[\s\S]*?<\/span>Saved/,'<span class="dt" style="background:none;box-shadow:inset 0 0 0 2px #87988f"></span>Not saved'):bar2({on:'Harvest'})}${hdL(o.r||'')}
<div class="bnd" style="top:132px">${no?fact('Days','Which days do you deliver?'):fact('Days',ev(s.d))}${week(s,o.kp)}</div>
<div class="bnd" style="top:368px"><div class="${D}">${fact('Times',s.t.length?s.t.length+' each day':'None yet',`<span class="ky">${ico('plus',18)}Add a time</span>`)}</div><div class="${D}">${times(BW,s.t,o.sel)}</div></div>
<div class="bnd" style="top:604px"><div class="${D}">${s.by==null?fact('Order by','Not set yet',step('Days before')):fact('Order by',cap1(hm(s.by))+', '+bef(s.n),step(s.n+(s.n==1?' day before':' days before')))}</div><div class="${D}">${cut(BW,s.by)}</div></div>${o.pop||''}`)};
