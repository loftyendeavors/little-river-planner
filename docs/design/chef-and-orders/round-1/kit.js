// Small parts the improvement round shares.
const hd=(t,s,keys,p)=>`<div class="hd1"><span class="t">${t}${s?`<small>${s}</small>`:''}</span><span class="f" style="gap:${p?6:8}px">${keys}</span></div>`;
const q='<span class="q">?</span>',chip=(t,n,on)=>`<span class="chp ${on?'on':''}">${t}${n!=null?` <small>${n}</small>`:''}</span>`,seg=(a,on=0)=>`<span class="seg">${a.map((x,i)=>`<i class="${i==on?'on':''}">${x}</i>`).join('')}</span>`;
const bf=(n,w)=>`<img class="bf" src="before/${n}.webp" style="width:${w}px">`;
const stage=(h,c='',st='')=>`<div class="stage ${c}" style="${st}">${h}</div>`;
const two=(b,a,z)=>`<div class="two"><div><span class="tag">Before</span>${stage(`<img class="bf" src="before/${b}.webp" style="width:100%">`)}</div><div><span class="tag a">After</span>${stage(a,'z',`--z:${z}`)}</div></div>`;
const part=(t,w,b)=>`<section class="part"><h2>${t}</h2>${w?`<p>${w}</p>`:''}${b}</section>`;
const notes=(a,nc=2)=>`<div class="notes" style="--nc:${nc}">${a.map((x,i)=>x?`<p><i>${i+1}</i><span>${x}</span></p>`:'').join('')}</div>`;
const ask=h=>`<div class="ask">${h}</div>`;
// every data-m gets its number, at the corner of the element, in the stage that holds it
const placeMarks=()=>document.querySelectorAll('.stage').forEach(s=>{const S=s.getBoundingClientRect();s.querySelectorAll('[data-m]').forEach(e=>{const r=e.getBoundingClientRect(),[dx,dy]=(e.dataset.mp||'0,0').split(',').map(Number),i=document.createElement('i');i.className='mk';i.textContent=e.dataset.m;i.style.cssText=`left:${r.right-S.left-15+dx}px;top:${r.top-S.top-15+dy}px`;s.append(i)})});
const M=(n,mp)=>n?` data-m="${n}"${mp?` data-mp="${mp}"`:''}`:'';
