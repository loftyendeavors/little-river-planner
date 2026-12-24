// The first-day card's bed with real crop rows in it. One green, no color for a crop.
const C={soil:['#dcc9b0','#d8c2a2','#c9b38f'],bed:'#f4f7f2',low:'#e7eae5',num:'#46504a',ink:'#16271e',open:'#1f6b41'};
// a: bed, b: its lowest edge, row: the row's line, dot: a plant, ink: words
const WAY={white:{grow:{a:'#f4f7f2',b:'#e7eae5',row:'#b9cbbf',dot:'#6f9680',ink:'#16271e'},pick:{a:'#f4f7f2',b:'#e7eae5',row:'#4f8367',dot:'#1f5c3c',ink:'#16271e'}},
 green:{grow:{a:'#d3e0d3',b:'#c6d5c7',row:'#a9c0ae',dot:'#5f8a71',ink:'#16271e'},pick:{a:'#53806a',b:'#4a7460',row:'#86ab95',dot:'#dfeee3',ink:'#ffffff'}}};
WAY.photo=WAY.green;
const box=(g,x,y,w,h,r)=>{g.beginPath();g.roundRect(x,y,w,h,r)},dpr=g=>g.getTransform().a;
const soil=(g,x,y,w,h,r,k)=>{g.save();const D=dpr(g);g.shadowColor='rgba(42,31,14,.25)';g.shadowBlur=22*k*D;g.shadowOffsetX=3*k*D;g.shadowOffsetY=8*k*D;const q=g.createLinearGradient(x,y,x+w,y+h);q.addColorStop(0,C.soil[0]);q.addColorStop(.35,C.soil[1]);q.addColorStop(1,C.soil[2]);g.fillStyle=q;box(g,x,y,w,h,r);g.fill();g.restore();g.strokeStyle='#fff';g.lineWidth=Math.max(1.2,2.2*k);g.stroke()};
const piece=(g,x,y,w,h,k,r,a,b)=>{g.fillStyle='rgba(70,50,20,.36)';box(g,x+k,y+2*k,w,h,r);g.fill();const q=g.createLinearGradient(0,y,0,y+h);q.addColorStop(0,a);q.addColorStop(.6,a);q.addColorStop(1,b);g.fillStyle=q;box(g,x,y,w,h,r);g.fill()};
const rows=(g,b,s,x,w,y0,y1,big)=>{const u=w/42;b[8].forEach(i=>{const X=x+Math.min(41.0,Math.max(1.0,i))*u*(big?.89:.86)+w*(big?.055:.07),step=b[7]*u,solid=!big||b[7]<2;g.lineCap='round';g.strokeStyle=solid?s.dot:s.row;g.lineWidth=big?(solid?2:1.1):.9;g.globalAlpha=big?1:.7;g.beginPath();g.moveTo(X,y0);g.lineTo(X,y1);g.stroke();g.globalAlpha=1;
 if(!solid){const n=Math.floor((y1-y0)/step),o=(y1-y0-n*step)/2;g.fillStyle=s.dot;for(let j=0;j<=n;j++){g.beginPath();g.arc(X,y0+o+j*step,b[7]<6?1.8:2.7,0,7);g.fill()}}})};
const fit=(g,t,max)=>{const o=[];let l='';for(const p of t.split(' ')){const n=l?l+' '+p:p;if(g.measureText(n).width<=max||!l)l=n;else{o.push(l);l=p}}o.push(l);return o};
const IMG={},load=()=>Promise.all(ROWS.filter(b=>b[3]).map(b=>new Promise((r,no)=>{const i=new Image;i.onload=()=>{IMG[b[3]]=i;r()};i.onerror=()=>no('no photo '+b[3]);i.src='../../../all-together/kit/ph/'+b[3]+'.webp'})));
const words=(g,way,b,s,x,y,w,h)=>{const cx=x+w/2;g.textAlign='center';const T=(t,yy,z,wt,c)=>{g.font=`${wt} ${z}px IS`;while(g.measureText(t).width>w-7&&z>13){z-=.5;g.font=`${wt} ${z}px IS`}g.fillStyle=c;g.fillText(t,cx,yy)};
 if(!s){T(b[0],y+23,15,680,C.num);T('Open',y+h-29,15,650,C.open);T('to Dec 31',y+h-12,13.5,540,C.open);return 0}
 T(b[0],y+23,15,680,s.ink);let yy=y+50;if(way=='photo'){const d=50,cy=y+59,i=IMG[b[3]];g.save();g.fillStyle='#fff';g.beginPath();g.arc(cx,cy,d/2+1.5,0,7);g.fill();g.beginPath();g.arc(cx,cy,d/2,0,7);g.clip();g.imageSmoothingQuality='high';g.drawImage(i,cx-d/2,cy-d/2,d,d);g.restore();yy=y+105}
 g.font='660 15px IS';const nm=g.measureText(b[1]).width>w-2?fit(g,b[1],w-4):[b[1]];nm.forEach((t,i)=>T(t,yy+i*16,15.5,660,s.ink));yy+=16*(nm.length-1)+17;g.font='500 13px IS';const v=fit(g,b[2],w-5);v.forEach((t,i)=>T(t,yy+i*15,13,500,s.ink));
 T(b[5],y+h-29,14,b[4]?660:500,s.ink);T(b[6],y+h-12,14,b[4]?500:660,s.ink)};
const garden=(g,way,x,y,p,h,big)=>{const n=ROWS.length,w=p*.755,m=big?22:5,k=big?1:.45,r=big?7:Math.max(1.8,w*.16);soil(g,x,y,n*p-(p-w)+2*m,h+2*m,big?10:4,k);
 ROWS.forEach((b,i)=>{const X=x+m+i*p,Y=y+m,s=b[1]&&WAY[way][b[4]?'pick':'grow'];piece(g,X,Y,w,h,big?1:.5,r,s?s.a:C.bed,s?s.b:C.low);if(big)words(g,way,b,s,X,Y,w,h);if(s&&(big||way=='white'))rows(g,b,s,X,w,big?Y+(way=='photo'?162:112):Y+6,big?Y+h-54:Y+h-6,big)})};
const ground=(g,W,H)=>{g.fillStyle='#d7e2d5';g.fillRect(0,0,W,H);const D=dpr(g),bl=p=>{g.save();g.shadowColor='#13241c1f';g.shadowBlur=14*D;g.shadowOffsetY=3*D;g.fillStyle='#c6d3c5';g.fill(new Path2D(p));g.restore()};bl(`M0 0H${W}V46C${W*.86} 70 ${W*.74} 20 ${W*.6} 40S${W*.3} 74 ${W*.16} 42S${W*.04} 110 0 130Z`);bl(`M${W} ${H*.62}C${W*.96} ${H*.68} ${W*.95} ${H*.82} ${W*.925} ${H}H${W}Z`)};
