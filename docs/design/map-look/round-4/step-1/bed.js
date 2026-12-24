// A planted bed, three ways. Everything but the planted part is the first-day card's bed, measured from it.
const C={soil:['#dcc9b0','#d8c2a2','#c9b38f'],bed:'#f4f7f2',low:'#e7eae5',num:'#46504a',ink:'#16271e',mut:'#4d5e54',open:'#1f6b41'};
// full: picking now. pale: still growing
const FAM={leaf:{full:'#a3c886',pale:'#d3e5c0',ink:'#1c3313'},plum:{full:'#c79ab4',pale:'#ead4df',ink:'#43162e'},clay:{full:'#e79a80',pale:'#f6d6c9',ink:'#4c1c0e'},gold:{full:'#ecc17d',pale:'#f8e6c5',ink:'#472d05'}};
const box=(g,x,y,w,h,r)=>{g.beginPath();g.roundRect(x,y,w,h,r)};
const soil=(g,x,y,w,h,r,k)=>{g.save();const D=g.getTransform().a;g.shadowColor='rgba(42,31,14,.25)';g.shadowBlur=22*k*D;g.shadowOffsetX=3*k*D;g.shadowOffsetY=8*k*D;const q=g.createLinearGradient(x,y,x+w,y+h);q.addColorStop(0,C.soil[0]);q.addColorStop(.35,C.soil[1]);q.addColorStop(1,C.soil[2]);g.fillStyle=q;box(g,x,y,w,h,r);g.fill();g.restore();g.strokeStyle='#fff';g.lineWidth=Math.max(1.2,2.2*k);g.stroke()};
const bed=(g,x,y,w,h,k,r)=>{g.fillStyle='rgba(70,50,20,.36)';box(g,x+1*k,y+2*k,w,h,r);g.fill();const q=g.createLinearGradient(0,y,0,y+h);q.addColorStop(0,C.bed);q.addColorStop(.6,C.bed);q.addColorStop(1,C.low);g.fillStyle=q;box(g,x,y,w,h,r);g.fill()};
const shade=(g,x,y,w,h,r)=>{const q=g.createLinearGradient(0,y,0,y+h);q.addColorStop(0,'rgba(255,255,255,.10)');q.addColorStop(.25,'rgba(36,24,10,0)');q.addColorStop(.6,'rgba(36,24,10,0)');q.addColorStop(1,'rgba(36,24,10,.075)');g.fillStyle=q;box(g,x,y,w,h,r);g.fill()};
const HEAD=148,KIND={lettuce:'lettuce',pea:'pea',cucumber:'cucumber',bean:'bean',onion:'onion',shallot:'shallot',pepper:'pepper',carrotM:'carrot',carrotO:'carrot',carrotY:'carrot',carrotP:'carrot'};
const planted=(g,way,b,x,y,w,h,k,r,big)=>{const f=FAM[b[4]];if(!f)return;const c=b[5]?f.full:f.pale;
 if(way=='full'){g.fillStyle=c;box(g,x,y,w,h,r);g.fill();shade(g,x,y,w,h,r)}
 if(way=='head'){const hh=big?HEAD-6:h*.34;g.save();g.globalAlpha=.38;g.fillStyle=f.full;box(g,x,y,w,h,r);g.fill();g.restore();g.fillStyle=f.full;box(g,x,y,w,hh,r);g.fill()}
 if(way=='real'){const a=big?HEAD+2:h*.06,e=big?56:h*.06;const s=w/3.5;g.save();{const t=y+(big?HEAD-14:0),q=g.createLinearGradient(0,t,0,big?y+h-34:y+h),S='222,212,194';q.addColorStop(0,`rgba(${S},${big?0:1})`);q.addColorStop(big?.12:.01,`rgba(${S},1)`);q.addColorStop(big?.9:.99,`rgba(${S},1)`);q.addColorStop(1,`rgba(${S},${big?0:1})`);g.fillStyle=q;if(big)g.fillRect(x,t,w,y+h-34-t);else{box(g,x,y,w,h,r);g.fill()}}if(!big){box(g,x,y,w,h,r);g.clip();const z=w/77;g.translate(x,y);g.scale(z,z);LEAVES.draw(g,KIND[b[3]],4,h*.04/z,69,h*.92/z,22,b[0]==7?.62:b[0]==1?.9:1)}else{box(g,x+.5,y+a-14,w-1,h-a-e+24,3);g.clip();LEAVES.draw(g,KIND[b[3]],x+4,y+a+2,w-8,h-a-e-9,22,b[0]==7?.62:b[0]==1?.9:1)}g.restore()}};
const fit=(g,t,max)=>{const o=[];let l='';for(const p of t.split(' ')){const n=l?l+' '+p:p;if(g.measureText(n).width<=max||!l)l=n;else{o.push(l);l=p}}o.push(l);return o};
const IMG={};const load=()=>Promise.all(Object.entries(ICON).map(([k,s])=>new Promise(r=>{const i=new Image;i.onload=()=>{IMG[k]=i;r()};i.src='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 48 48">${s}</svg>`)})));
const words=(g,way,b,x,y,w,h)=>{const cx=x+w/2,f=FAM[b[4]],ink=way=='real'||!f?C.ink:f.ink;g.textAlign='center';g.textBaseline='alphabetic';const T=(t,yy,z,wt,c)=>{g.font=`${wt} ${z}px IS`;while(g.measureText(t).width>w-7&&z>13){z-=.5;g.font=`${wt} ${z}px IS`}g.fillStyle=c;g.fillText(t,cx,yy)};
 T(b[0],y+23,15,680,f&&way!='real'?ink:C.num);if(!f){T('Open',y+h-29,15,650,C.open);T('to Dec 31',y+h-12,13.5,540,C.open);return}
 const z=46;g.save();g.shadowColor='rgba(30,30,10,.22)';g.shadowBlur=5*g.getTransform().a;g.shadowOffsetY=1.500*g.getTransform().a;g.drawImage(IMG[b[3]],cx-z/2,y+33,z,z);g.restore();
 g.font='660 15px IS';let yy=y+98;const nm=fit(g,b[1],w-4);if(nm.some(t=>g.measureText(t).width>w-3)||nm.length>1){nm.forEach((t,i)=>T(t,yy+i*15,14,660,ink));yy+=15*(nm.length-1)}else T(nm[0],yy,15.5,660,ink);
 yy+=17;g.font='500 13px IS';fit(g,b[2],w-5).slice(0,3).forEach((t,i)=>T(t,yy+i*14.500,13,500,ink));
 const di=way=='full'?ink:C.ink;T(b[6],y+h-29,b[5]?14:14,b[5]?660:500,di);T(b[7],y+h-12,14,b[5]?500:660,di)};
// garden(g, way, x, y, pitch, length, big)
const garden=(g,way,x,y,p,h,big)=>{const n=ROWS.length,w=p*.755,m=big?22:5,k=big?1:.45,r=big?7:Math.max(1.8,w*.16);soil(g,x,y,n*p-(p-w)+2*m,h+2*m,big?10:4,k);
 ROWS.forEach((b,i)=>{const X=x+m+i*p,Y=y+m;bed(g,X,Y,w,h,big?1:.5,r);planted(g,way,b,X,Y,w,h,k,r,big);if(big)words(g,way,b,X,Y,w,h)})};
// the card's own quiet ground, the same behind all three, so only the beds differ
const ground=(g,W,H)=>{g.fillStyle='#d7e2d5';g.fillRect(0,0,W,H);const D=g.getTransform().a;const bl=p=>{g.save();g.shadowColor='#13241c1f';g.shadowBlur=14*D;g.shadowOffsetY=3*D;g.fillStyle='#c6d3c5';g.fill(new Path2D(p));g.restore()};bl(`M0 0H${W}V46C${W*.86} 70 ${W*.74} 20 ${W*.6} 40S${W*.3} 74 ${W*.16} 42S${W*.04} 110 0 130Z`);bl(`M${W} ${H*.62}C${W*.96} ${H*.68} ${W*.95} ${H*.82} ${W*.925} ${H}H${W}Z`)};
