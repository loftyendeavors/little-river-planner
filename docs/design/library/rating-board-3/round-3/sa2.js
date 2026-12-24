// uses cal
/*board*/
const CR5='<svg viewBox="0 0 100 100" style="width:30px;height:30px"><path fill="#10231c" d="M19 87Q42 60 25 41L62 24Q69 31 72 39Q80 40 87 48Q80 47 74 51C81 63 72 68 68 58Q65 69 81 87Q51 108 19 87Z"/><path fill="#fff" stroke="#10231c" stroke-width="4.8" stroke-linejoin="round" d="M32 57Q25 53 30 44Q20 48 16 55C7 50 11 35 23 30Q16 31 11 36C9 20 29 10 47 17Q44 13 37 12C46 0 68 3 71 17Q83 12 88 26L82 25Q91 37 79 41Q78 36 73 33Q74 38 70 41L61 36Q58 45 46 47Q35 48 32 57Z"/><circle cx="64.500" cy="45.500" r="3.200" fill="#fff"/></svg>';
const SP5=(s=22)=>`<svg viewBox="0 0 24 24" style="width:${s}px;height:${s}px;flex:none"><path d="M10 3.500 12 10l6.500 2-6.500 2-2 6.500L8 14l-6.500-2L8 10ZM19 3l.8 2.200L22 6l-2.200.8L19 9l-.8-2.200L16 6l2.200-.8Z" fill="#1f6b41"/></svg>`;
const S5=(t,k,c='')=>`<div class="s5 ${c}"><span class="c5">${CR5}</span><p>${t}</p>${k?`<span class="k5">${k}</span>`:''}</div>`;
const A5=(t,s)=>`<div class="a5">${SP5()}<div class="g1"><b>${t}</b><small>${s}</small></div>${ico('r',18,'#52645a')}</div>`;

const L=(o,j=1)=>`<div class="lp cal9">${bar(o)}${j?jobs():''}</div>`;
const NW=(o,j=1)=>{const t=document.createElement('div');t.innerHTML=L(o,j);const K=t.querySelector('.hd1>.f'),ks=[...K.children],wk=ks[0],td=ks.find(e=>e.textContent=='Today'),ar=ks.slice(-2);wk.innerHTML=`<svg class="ico" viewBox="0 0 24 24" style="width:18px;height:18px;stroke:currentColor"><rect x="3.500" y="5" width="17" height="15.500" rx="3"/><path d="M3.500 10h17M8 2.800v4M16 2.800v4"/></svg>`+'Whole week';const g=document.createElement('span');g.className='grp';g.append(ar[0]);if(td)g.append(td);g.append(ar[1]);K.append(g);const b=t.querySelector('.bl');if(b.children.length==1)b.classList.add('one1');return t.innerHTML};
const old=bf=>bf,st4=[['One kind of work',{s:5}],['A free day',{s:2}],['The whole week',{s:null}],['Today, partly done',{s:3,td:3,dn:{0:14,1:3,3:3},part:{0:1,1:2},late:2}]];
document.body.innerHTML=`<div class="sheet" style="padding:0;--w:1480px">${NW({s:0},0)}</div>`;
{const b=document.querySelector('.bl');b.insertAdjacentHTML('afterend',`<div class="two5">${S5('14 jobs today. Shall we go through them?','Start')}<div class="s5">${SP5(26)}<p>Autopilot suggests 60 min more water for Front Field South on Saturday</p><span class="k5" style="background:#eef2ef;color:#13241c">Look</span></div></div>`)}
