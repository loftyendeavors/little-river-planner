// The first-day card's garden, planted. Beds hold only their number and the plants, pressed into them; every word stands outside, on the ground.
const C={soil:['#dccab1','#d6c09f','#c8b18c'],ink:'#1b2c23',mut:'#4c5e54',num:'#46504a'};
// top and foot of a bed, the pressed mark, its light edge. The two greens are the film's
const S={open:{a:'#f7f9f4',b:'#e6eae4'},grow:{a:'#dcebd9',b:'#bddac1',m:'rgba(38,92,62,.42)',l:'rgba(255,255,255,.85)'},pick:{a:'#9ccaa4',b:'#73ae84',m:'rgba(16,66,42,.46)',l:'rgba(255,255,255,.42)'}};
const box=(g,x,y,w,h,r)=>{g.beginPath();g.roundRect(x,y,w,h,r)},dpr=g=>g.getTransform().a;
const cast=(g,c,b,x,y,f)=>{g.save();const D=dpr(g);g.shadowColor=c;g.shadowBlur=b*D;g.shadowOffsetX=x*D;g.shadowOffsetY=y*D;f();g.restore()};
const soil=(g,x,y,w,h,r,k)=>{const q=g.createLinearGradient(x,y,x+w*.6,y+h*1.6);q.addColorStop(0,C.soil[0]);q.addColorStop(.45,C.soil[1]);q.addColorStop(1,C.soil[2]);const f=()=>{g.fillStyle=q;box(g,x,y,w,h,r);g.fill()};cast(g,'rgba(40,50,30,.20)',34*k,4*k,14*k,f);cast(g,'rgba(40,40,20,.22)',5*k,1*k,2*k,f);g.strokeStyle='#fffefa';g.lineWidth=Math.max(1.2,2*k);g.stroke()};
const piece=(g,x,y,w,h,r,s,k)=>{const q=g.createLinearGradient(0,y,0,y+h);q.addColorStop(0,s.a);q.addColorStop(.35,s.a);q.addColorStop(1,s.b);const f=()=>{g.fillStyle=q;box(g,x,y,w,h,r);g.fill()};cast(g,'rgba(84,58,22,.30)',5*k,1.5*k,3*k,f);cast(g,'rgba(84,58,22,.45)',1.2*k,.6*k,1*k,f);g.save();box(g,x,y,w,h,r);g.clip();g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=1.6*k;box(g,x+.3*k,y+.3*k,w+2,h+2,r);g.stroke();g.restore()};
// rows at their places across the bed, every plant of its 20 ft counted
const rows=(g,b,s,x,w,y0,y1)=>{const pad=w*.13,n=Math.round(240/b[7]),step=(y1-y0)/n;b[8].forEach(i=>{const X=x+pad+(w-2*pad)*i/42;g.lineCap='round';
 if(b[7]<2){for(const[c,d,z]of[[s.l,1.1,1.5],[s.m,0,1.7]]){g.strokeStyle=c;g.lineWidth=z;g.beginPath();g.moveTo(X+d,y0);g.lineTo(X+d,y1);g.stroke()}return}
 const r=b[7]<6?1.35:2.5;for(let j=0;j<n;j++){const Y=y0+(j+.5)*step;g.fillStyle=s.l;g.beginPath();g.arc(X+.7,Y+.9,r,0,7);g.fill();g.fillStyle=s.m;g.beginPath();g.arc(X,Y,r,0,7);g.fill()}})};
const fit=(g,t,max)=>{const o=[];let l='';for(const p of t.split(' ')){const n=l?l+' '+p:p;if(g.measureText(n).width<=max||!l)l=n;else{o.push(l);l=p}}o.push(l);return o};
const garden=(g,x,y,p,h,big,ratio=.62)=>{const n=ROWS.length,w=p*ratio,m=big?26:5.5,k=big?1:.5,r=big?8:2.6,W=n*p-(p-w)+2*m;soil(g,x,y,W,h+2*m,big?12:4.5,k);
 ROWS.forEach((b,i)=>{const X=x+m+i*p,Y=y+m,s=b[1]?b[4]?S.pick:S.grow:S.open;piece(g,X,Y,w,h,r,s,k);if(!big)return;g.textAlign='center';g.font='640 15px IS';g.fillStyle=C.num;g.fillText(b[0],X+w/2,Y+23);if(b[1])rows(g,b,s,X,w,Y+38,Y+h-13)});
 if(!big)return W;const T=(t,X,Y,z,wt,c)=>{g.font=`${wt} ${z}px IS`;g.fillStyle=c;g.textAlign='center';g.fillText(t,X,Y)},mid=(i,j)=>x+m+(i*p+j*p+w)/2;
 // one name over the beds that share it; varieties the same way under them
 for(let i=0;i<n;){let j=i;while(j+1<n&&ROWS[j+1][1]===ROWS[i][1])j++;const t=ROWS[i][1]||'Open',cx=mid(i,j);g.font='640 18px IS';const L=j>i?[t]:fit(g,t,p-6);L.forEach((q,a)=>T(q,cx,y-16-(L.length-1-a)*20,18,640,ROWS[i][1]?C.ink:'#1f6b41'));i=j+1}
 const fy=y+h+2*m;ROWS.forEach((b,i)=>{const cx=mid(i,i);T((b[1]?b[5]+' ':'To ')+(b[6]||'Dec 31'),cx,fy+28,15,b[4]?640:560,C.ink)});
 for(let i=0;i<n;){let j=i;while(ROWS[i][2]&&j+1<n&&ROWS[j+1][2]===ROWS[i][2])j++;if(ROWS[i][2]){g.font='450 14px IS';fit(g,ROWS[i][2],(j-i+1)*p-10).forEach((q,a)=>T(q,mid(i,j),fy+49+a*17,14,450,C.mut))}i=j+1}return W};
const ground=(g,W,H)=>{g.fillStyle='#dbe5d9';g.fillRect(0,0,W,H);const D=dpr(g),bl=p=>cast(g,'#13241c14',18,0,3,()=>{g.fillStyle='#cfdbce';g.fill(new Path2D(p))});bl(`M0 0H${W}V26C${W*.86} 46 ${W*.74} 6 ${W*.6} 20S${W*.3} 48 ${W*.16} 22S${W*.04} 74 0 92Z`);bl(`M${W} ${H*.7}C${W*.97} ${H*.75} ${W*.965} ${H*.86} ${W*.95} ${H}H${W}Z`)};
