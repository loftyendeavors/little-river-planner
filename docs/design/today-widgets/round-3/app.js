// The page to press. Nothing is kept: a reload starts the morning again.
let S={},cur='doors',past=[],busy=0;const MS=340,EASE='cubic-bezier(.22,.8,.24,1)',still=matchMedia('(prefers-reduced-motion:reduce)').matches;
document.body.innerHTML=page({now:cur})+'';const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)];
q('.lap').insertAdjacentHTML('beforeend',`<div class="pl">${list(S)}</div>`);q('.sl').setAttribute('aria-live','polite');
const wide=()=>document.documentElement.clientWidth,small=()=>matchMedia('(max-width:899px)').matches,Zs=()=>small()?Math.min(330,wide()-60):330;
const fit=()=>{document.body.classList.toggle('small',small());q('.lap').style.zoom=small()?1:Math.min(wide()/1707,innerHeight/842);document.body.style.background=small()?'':'#bcd3b8';if(small()!=fit.was){fit.was=small();const b=q('.sl');b.innerHTML=thing(cur,Zs(),cur=='sow'&&S.have)}};
const open=id=>!S[id]&&id!='rest',nextOf=()=>ORDER.find(open)||'rest';
// everything but the big thing changes in place
const calm=()=>{q('[data-count]').innerHTML=count(S);q('.then').style.visibility=S.water||cur=='water'?'hidden':'';
 TAG.forEach((t,i)=>{const old=q(`[data-tag="${i}"]`),d=document.createElement('div');d.innerHTML=tag(t,i,S,cur);const n=d.firstChild;old.className=n.className;const a=old.querySelector('button'),b=n.querySelector('button');a.dataset.go=b.dataset.go;b.hasAttribute('tabindex')?a.tabIndex=-1:a.removeAttribute('tabindex');a.querySelector('b').textContent=b.querySelector('b').textContent;const m=old.querySelector('.mn'),k=n.querySelector('.mn');if(m&&!k)m.remove();if(!m&&k)old.append(k);q(`[data-line="${i}"]`).setAttribute('class',t.j.every(j=>S[j])?'dn':'')});
 J.forEach(j=>qa(`[data-row="${j.id}"]`).forEach(r=>{r.classList.toggle('dn',!!S[j.id]);const w=S[j.id],m=r.querySelector('em');r.querySelector('p small').textContent=w=='off'?said(j,w,1):j.at;m.textContent=w?said(j,w,1):j.rem||j.at;m.className=j.hot&&!w?'h':'';r.querySelector('.o').setAttribute('aria-pressed',!!S[j.id])}));
 qa('.gp').forEach(g=>g.querySelector('.v').textContent=='Late'&&g.classList.toggle('h',GROUPS[0][1].some(i=>!S[i])))};
const show=(id,back,focus,again)=>{if(id==cur&&!again){calm();return}cur=id;const box=q('.sl'),was=[...box.children],d=document.createElement('div');d.innerHTML=thing(id,Zs(),id=='sow'&&S.have);const n=d.firstChild;was.slice(0,-1).forEach(e=>e.remove());const o=was.at(-1);box.append(n);calm();o.inert=true;const w=(box.offsetWidth+20)*(back?-1:1),T={duration:still?1:MS,easing:EASE,fill:'both'};
 n.animate([{transform:`translateX(${w}px)`},{transform:'none'}],T);o.animate([{transform:'none',opacity:1},{transform:`translateX(${-w}px)`,opacity:.4}],T).onfinish=()=>o.remove();if(focus){const k=n.querySelector('.k');k&&k.focus({preventScroll:true})}};
const keep=()=>past.push([{...S},cur]),settle=(id,how)=>{keep();S={...S,[id]:how}};
const drawerTo=on=>{const d=q('.dr');q('.vl').classList.toggle('op',on);d.classList.toggle('op',on);d.inert=!on;q('.lc').inert=q('.farm').inert=q('.bar').inert=on;(on?d.querySelector('.k'):q('.ls')).focus({preventScroll:true})};
document.addEventListener('click',e=>{const t=e.target.closest('[data-do],[data-go],[data-tick]');if(!t)return;const a=t.dataset;
 if(a.tick){const id=a.tick;keep();S={...S};S[id]?delete S[id]:S[id]='done';cur==id&&S[id]||cur=='rest'?show(nextOf()):calm();return}
 if(a.go!==undefined){a.go&&show(a.go,0,1);return}
 if(a.do=='list')small()?q('.pl').scrollIntoView({behavior:still?'auto':'smooth'}):drawerTo(true);
 if(a.do=='shut')drawerTo(false);
 if(a.do=='undo'&&past.length){const[s,c]=past.pop();S=s;show(c,1,0,1)}
 if(a.do=='done'||a.do=='off'){if(t.closest('[inert]'))return;if(cur=='sow'&&!S.have&&a.do=='off'){keep();S={...S,have:1};show('sow',0,e.detail==0,1);return}
 settle(cur,cur=='sow'&&!S.have?'ordered':a.do);show(nextOf(),0,e.detail==0)}});
document.addEventListener('keydown',e=>{if(e.key=='Escape'&&q('.dr.op'))drawerTo(false);if(e.key=='z'&&(e.ctrlKey||e.metaKey)){e.preventDefault();q('[data-do=undo]').click()}});
addEventListener('resize',fit);fit();
