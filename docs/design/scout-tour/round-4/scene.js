// Today, with the tour on it. Laptop: scene.lap(), phone: scene.ph(). Every picture and the film are made from these.
const tkeys=(q,pr)=>[[q?'Speak':'Silence'],['Stop'],['Next']].map((k,i)=>`<span class="ky ${pr==i?'dn':''}">${k[0]}</span>`).join('');
const tbar=(line,o={})=>o.p?`<div class="tb p"><div class="to"><span class="hdx ${o.q?'hush':''}" style="width:44px;height:44px">${CR}</span><p class="li">${line}</p></div><div class="ks">${tkeys(o.q,o.pr)}</div></div>`:`<div class="tb l"><span class="hdx ${o.q?'hush':''}" style="width:44px;height:44px">${CR}</span><p class="li">${line}</p><div class="ks">${tkeys(o.q,o.pr)}</div></div>`;
const copyBar=h=>h.replace(/<span class="ac"><span class="sv0">.*?Saved.*?<\/svg><\/span>/,'<span class="ac"><span class="pcop">Practice copy</span></span>');
const tick0='.lists4 .ring';
const lapPage=()=>`<div class="scr">${copyBar(lap4(1386,{sl:()=>''}))}</div>`;
// said: how many words are out; the rest wait in gray
const words=(s,n)=>{const w=s.split(' ');return w.slice(0,n).join(' ')+(n<w.length?` <s>${w.slice(n).join(' ')}</s>`:'')};
