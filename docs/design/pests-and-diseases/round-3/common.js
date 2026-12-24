// The frame of ../../growing/round-3, with Pests as a place in the kept row under the bar.
const PX='../page-round-2/',PLP=[['Overview',''],['House A','<small class="hot">damp</small><b>72°</b>'],['House B','<b>73°</b>'],['Glass house','<b>71°</b>'],['Cuke Tunnel','<small>water ideal</small>'],['Fields','<small>water ideal</small>'],['Equipment','<small>all on</small>'],['Pests','<small class="hot">2 high</small>']];
const fr=(h,b,H=842,x='')=>lap3('Pests',h,b,H,PLP).replace('1.35fr','1fr').replace(/<\/div>$/,x+'</div>');
const seg2=on=>`<span class="sg3" style="height:48px;background:#d5e0d9">${['Now','Releases and sprays'].map((t,i)=>`<i class="${i==on?'on':''}" style="line-height:40px">${t}</i>`).join('')}</span>`;
const img=(s,z='')=>`<img src="${PX}${s}.webp"${z?` style="${z}"`:''}>`;
const fw=(t,c)=>ky(t,c+' fw');
// a phone page that is longer than the screen, moved up by u px
const ph3=(top,h,u=0,k='',o={})=>pho(`${top}<div style="margin-top:${-u}px">${h}</div>`,k,{t:'9:05',...o}).replace('class="ph0"','class="ph0" data-runs="1"');
const bn3=(n,l,p)=>bn(n,l,p).replace('before-'+n+'-laptop.png','before/'+n+'-laptop.webp').replace('before-'+n+'-phone.png','before/'+n+'-phone.webp');
