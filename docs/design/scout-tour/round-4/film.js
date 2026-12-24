// One clock. setT(seconds) puts the page where it is at that moment.
const HOST=()=>document.querySelector('.stg');
document.body.innerHTML=`<div class="stg" style="position:relative;width:1706px;height:842px;overflow:hidden;background:var(--sage)">${copyBar(lap4(1386,{sl:()=>''}))}<div class="ftb"></div><div id="mk" class="mkl"></div><div id="tb"></div><svg id="cur" class="cur" viewBox="0 0 26 26"><path d="M5 2v18.500l4.800-4.300 3.200 7 3.200-1.500-3.200-6.800H20Z" fill="#13241c" stroke="#fff" stroke-width="1.600" stroke-linejoin="round"/></svg></div>`;
const lapE=document.querySelector('.lap'),bx=document.querySelector('.bx');lapE.style.borderRadius=0;lapE.style.overflow='visible';lapE.style.width='1706px';
const kids=[...lapE.children].filter(e=>e!=bx);const inner=document.createElement('div');inner.style.cssText='position:relative';kids.forEach(k=>inner.append(k));lapE.append(inner);bx.style.zIndex=5;const band=document.createElement('div');band.style.cssText='position:absolute;left:0;right:0;top:0;height:68px;background:var(--sage);z-index:4';lapE.append(band);
const Q=s=>document.querySelector(s),ringEl=document.querySelectorAll('.lists4 .ring')[1],rowEl=ringEl.closest('.jl'),undoEl=[...document.querySelectorAll('.bx .ac')].find(e=>/Undo/.test(e.textContent)),houseEl=Q('[data-id=house]');
undoEl.style.borderRadius='12px';Q('.lists4').style.marginTop=0;
const SCR=68;
let B;
const measure=()=>{inner.style.transform='none';document.getElementById('tb').innerHTML=tbar('x');const h=HOST(),hd=boxOf(h,Q('.tb .hdx'),-6,99),r=boxOf(h,ringEl,9,99),u=boxOf(h,undoEl,2,13),w=boxOf(h,rowEl,0,14),p=boxOf(h,houseEl,0,18);p.y-=SCR;w.x+=4;w.w-=8;B={hd,r,u,w,p}};
const L=[[0.3,'Tick a job when it’s done.'],[2.9,'Wrong one? Undo puts it back.'],[5.5,'Can’t get to one today? Press it, then Tomorrow.'],[8.75,'Press a house for its air, water and crop.']];
// from, to, when the light leaves
const F=()=>[[B.hd,B.r,.35],[B.r,B.u,3.25],[B.u,B.w,6.35],[B.w,B.p,8.95]];
const C=[[0,1180,560],[1.5,1180,560],[2.25,56,455],[4.0,56,455],[4.85,1408,42],[7.4,1408,42],[8.3,1236,802],[9.6,1236,802],[10.6,1030,560],[13,1030,560]];
const PRESS=[2.5,5.05,8.5];
function setT(t){if(!B)measure();
 const l=[...L].reverse().find(x=>t>=x[0]),n=l?Math.floor((t-l[0])*3.3)+1:0;const pr=t>8.42&&t<8.62?2:-1;
 document.getElementById('tb').innerHTML=tbar(l?words(l[1],n):'',{pr});
 // the page moves up 68 px so that the panel stands clear of her line
 inner.style.transform=`translateY(${-SCR*spring((t-8.95)/.9)}px)`;
 // tick, then taken back
 const on=t>=2.5&&t<5.1;ringEl.style.cssText=on?'background:#1f6b41 url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\'%3E%3Cpath d=\'m6.500 12.500 3.700 3.700 7.300-8\' fill=\'none\' stroke=\'%23fff\' stroke-width=\'2.800\' stroke-linecap=\'round\' stroke-linejoin=\'round\'/%3E%3C/svg%3E");border-color:#1f6b41;box-shadow:none':'';
 // the light
 const f=[...F()].reverse().find(x=>t>=x[2]);let h='';if(f){const D=flight(f[0],f[1]),u=(t-f[2])/D;const last=f[1]===B.p,wd=last&&t>10.35&&t<11.75?Math.sin(Math.PI*(t-10.35)/1.4)**2:0;h=u<1?between(f[0],f[1],u,f[0]===B.hd):SOFT(f[1],1,wd)}
 document.getElementById('mk').innerHTML=h;
 // his hand
 let i=C.findIndex((c,j)=>C[j+1]&&t<C[j+1][0]);if(i<0)i=C.length-2;const a=C[i],b=C[i+1],p=spring((t-a[0])/(b[0]-a[0]),6),d=PRESS.some(x=>Math.abs(t-x)<.09)?.86:1;const cu=document.getElementById('cur');cu.style.transform=`translate(${a[1]+(b[1]-a[1])*p}px,${a[2]+(b[2]-a[2])*p}px) scale(${d})`;
}
Object.assign(window,{setT});
