// The first-day card's garden, planted. Beds hold only their number and the plants, pressed into them; every word stands outside, on the ground.
const C={soil:['#dccab1','#d6c09f','#c8b18c'],ink:'#1b2c23',mut:'#4c5e54',num:'#46504a'};
// top and foot of a bed, the pressed mark, its light edge. The two greens are the film's
const TONE={film:{open:{a:'#f8faf5',b:'#ecefea'},grow:{a:'#dbead9',b:'#cadfcb',m:'#86b495'},pick:{a:'#94c5a0',b:'#80b590',m:'#4f9068'}},
 field:{open:{a:'#f8faf5',b:'#eceee7'},grow:{a:'#e0ead3',b:'#d1dfc2',m:'#94b47b'},pick:{a:'#a3c48e',b:'#90b47b',m:'#628f4e'}}};let S=TONE.film;
const box=(g,x,y,w,h,r)=>{g.beginPath();g.roundRect(x,y,w,h,r)},dpr=g=>g.getTransform().a;
const cast=(g,c,b,x,y,f)=>{g.save();const D=dpr(g);g.shadowColor=c;g.shadowBlur=b*D;g.shadowOffsetX=x*D;g.shadowOffsetY=y*D;f();g.restore()};
const soil=(g,x,y,w,h,r,k)=>{const q=g.createLinearGradient(x,y,x+w*.6,y+h*1.6);q.addColorStop(0,C.soil[0]);q.addColorStop(.45,C.soil[1]);q.addColorStop(1,C.soil[2]);const f=()=>{g.fillStyle=q;box(g,x,y,w,h,r);g.fill()};cast(g,'rgba(40,50,30,.20)',34*k,4*k,14*k,f);cast(g,'rgba(40,40,20,.22)',5*k,1*k,2*k,f);g.strokeStyle='#fffefa';g.lineWidth=Math.max(1.2,2*k);g.stroke()};
const piece=(g,x,y,w,h,r,s,k)=>{const q=g.createLinearGradient(0,y,0,y+h);q.addColorStop(0,s.a);q.addColorStop(.35,s.a);q.addColorStop(1,s.b);const f=()=>{g.fillStyle=q;box(g,x,y,w,h,r);g.fill()};cast(g,'rgba(84,58,22,.30)',5*k,1.5*k,3*k,f);cast(g,'rgba(84,58,22,.45)',1.2*k,.6*k,1*k,f);g.save();box(g,x,y,w,h,r);g.clip();g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=1.6*k;box(g,x+.3*k,y+.3*k,w+2,h+2,r);g.stroke();g.restore()};
// a row is one fine line at its true place across the bed. Plants 4 in or more apart part it into dashes, one a plant, all 20 ft of them; the line is a little fuller the nearer the first picking
const rows=(g,b,s,x,w,y0,y1)=>{const pad=w*.13,W=1.7+1.1*FULL[b[0]],n=Math.round(240/b[7]),step=(y1-y0)/n;g.fillStyle=s.m;b[8].forEach(i=>{const X=x+pad+(w-2*pad)*i/42;if(b[7]<2){box(g,X-W/2,y0,W,y1-y0,W/2);g.fill();return}
 const L=b[7]<6?step*.62:step*.56;for(let j=0;j<n;j++){box(g,X-W/2,y0+(j+.5)*step-L/2,W,L,W/2);g.fill()}})};
const fit=(g,t,max)=>{const o=[];let l='';for(const p of t.split(' ')){const n=l?l+' '+p:p;if(g.measureText(n).width<=max||!l)l=n;else{o.push(l);l=p}}o.push(l);return o};
const garden=(g,x,y,p,h,big,ratio=.62)=>{const n=ROWS.length,w=p*ratio,m=big?26:5.5,k=big?1:.5,r=big?8:2.6,W=n*p-(p-w)+2*m;soil(g,x,y,W,h+2*m,big?12:4.5,k);
 ROWS.forEach((b,i)=>{const X=x+m+i*p,Y=y+m,s=b[1]?b[4]?S.pick:S.grow:S.open;piece(g,X,Y,w,h,r,s,k);if(!big)return;if(b[1])rows(g,b,s,X,w,Y+38,Y+h-14);g.textAlign='center';g.font='640 15px IS';g.fillStyle=C.num;g.fillText(b[0],X+w/2,Y+23);});
 if(!big)return W;const T=(t,X,Y,z,wt,c)=>{g.font=`${wt} ${z}px IS`;g.fillStyle=c;g.textAlign='center';g.fillText(t,X,Y)},mid=(i,j)=>x+m+(i*p+j*p+w)/2;
 // above: the icon over its bed, then its crop. Below: when, then the variety
 ROWS.forEach((b,i)=>{if(b[1])icon(g,KIND[b[1]],mid(i,i),y-50,42)});
 for(let i=0;i<n;){let j=i;const t=ROWS[i][1]||'Open';T(t==='Seasoning pepper'?'Pepper':t,mid(i,j),y-20,17,640,ROWS[i][1]?C.ink:'#1f6b41');i=j+1}
 const fy=y+h+2*m;ROWS.forEach((b,i)=>T((b[1]?b[5]+' ':'To ')+(b[6]||'Dec 31'),mid(i,i),fy+28,15,b[4]?640:560,C.ink));
 for(let i=0;i<n;){let j=i;if(ROWS[i][2]){g.font='450 14px IS';fit(g,ROWS[i][2],(j-i+1)*p-10).forEach((q,a)=>T(q,mid(i,j),fy+49+a*17,14,450,C.mut))}i=j+1}return W};
const ground=(g,W,H)=>{g.fillStyle='#dbe5d9';g.fillRect(0,0,W,H);const D=dpr(g),bl=p=>cast(g,'#13241c14',18,0,3,()=>{g.fillStyle='#cfdbce';g.fill(new Path2D(p))});bl(`M0 0H${W}V26C${W*.86} 46 ${W*.74} 6 ${W*.6} 20S${W*.3} 48 ${W*.16} 22S${W*.04} 74 0 92Z`);bl(`M${W} ${H*.7}C${W*.97} ${H*.75} ${W*.965} ${H*.86} ${W*.95} ${H}H${W}Z`)};
