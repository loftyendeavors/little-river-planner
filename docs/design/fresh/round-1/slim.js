// The first-day card's beds, on his own farm: long slim separate beds, softly squared, a raised edge, soil between, the number at the head. Color only where the page is about that bed.
GROUNDS.day={n:'First day',base:'#d7e2d6',lawn:'#cbdcc6',path:'#f5f6f0',gravel:'#e6e9df',plot:'#dbd4bf',hedge:'#a9c2aa',water:'#a8cdd6',rim:'#fbfcf9',white:'#fbfcf9',ts:'#3b6143',sh:'#274630',roof:['#c4cfca','#b9c5c0','#ced7d2'],wood:['#c1d0c2','#c7d5c7'],ta:.15,sa:.16};
const SOIL='#d3bb95',BEDC='#f3f7f1',SLM={1:.88,2:.88,0:.9,5:.84,6:.84,15:.84,7:.82,8:.82,3:.84,9:.84,10:.86,4:.84,11:.84,12:.84,13:.84,14:.84,16:.9};
const DOT=(x,k,cx,cy,d)=>LOOK.dot?LOOK.dot(x,k,cx,cy,d):0;
const NURS=[984,289,42,116];
const slimBed=(x,q,c,k,parts,e)=>{const r=Math.max(1.4,Math.min(6,3.6*k));x.fillStyle='#6b522e';x.globalAlpha=.34;LOOK.rr(x,[q[0]+.7*k,q[1]+1.9*k,q[2],q[3]],r);x.fill();x.globalAlpha=1;x.fillStyle=c;LOOK.rr(x,q,r);x.fill();
 if(parts){x.save();LOOK.rr(x,q,r);x.clip();parts.forEach((p,i)=>{x.fillStyle=p.col;const v=e?[q[0]+q[2]*p.f0,q[1]+q[3]*p.r0,q[2]*(p.f1-p.f0),q[3]*(p.r1-p.r0)]:[q[0]+q[2]*p.r0,q[1]+q[3]*p.f0,q[2]*(p.r1-p.r0),q[3]*(p.f1-p.f0)];x.fillRect(...v);if(i&&p.f0>0){x.fillStyle='#ffffffb0';e?x.fillRect(v[0]-.8*k,v[1],1.6*k,v[3]):x.fillRect(v[0],v[1]-.8*k,v[2],1.6*k)}});x.restore()}
 const g=e?x.createLinearGradient(q[0],0,q[0]+q[2],0):x.createLinearGradient(0,q[1],0,q[1]+q[3]);g.addColorStop(0,'#ffffff14');g.addColorStop(.62,'#24180a00');g.addColorStop(1,'#24180a12');x.fillStyle=g;LOOK.rr(x,q,r);x.fill();x.strokeStyle='#ffffff66';x.lineWidth=Math.max(.6,.8*k);LOOK.rr(x,[q[0]+.4*k,q[1]+.4*k,q[2]-.8*k,q[3]-.8*k],r);x.stroke()};
const slimSheet=(x,q,k,house,dpr,lift=0)=>{const r=Math.max(3,Math.min(10,5*k)),c=house?'#eaefe9':SOIL;x.save();x.fillStyle=c;x.shadowColor='#33210c'+(lift?'52':'38');x.shadowBlur=(13+16*lift)*k*dpr;x.shadowOffsetX=1.6*k*dpr;x.shadowOffsetY=(5.5+8*lift)*k*dpr;LOOK.rr(x,q,r);x.fill();x.restore();if(!house){const g=x.createLinearGradient(q[0],q[1],q[0]+q[2],q[1]+q[3]);g.addColorStop(0,'#ffffff26');g.addColorStop(1,'#6b452014');x.fillStyle=g;LOOK.rr(x,q,r);x.fill()}x.strokeStyle='#fff';x.lineWidth=Math.max(1.2,1.9*k);LOOK.rr(x,q,r);x.stroke()};
// hot(b,g) says whether a bed is what the page is about: false, true, or a color
const slimGarden=(x,g,o)=>{const{S,ox=0,oy=0,D=188,dpr=1,hot=()=>false,lift=0,nums=1}=o,k=Math.min(2.4,Math.max(.7,S*.62)),P=q=>[(q[0]-ox)*S,(q[1]-oy)*S,q[2]*S,q[3]*S];
 if(g=='N'){const q=P(NURS),n=8,pad=4*S,gap=2.2*S,h=(q[3]-2*pad-(n-1)*gap)/n,w=(q[2]-2*pad-3*S)/2;slimSheet(x,q,k,1,dpr,lift);for(let i=0;i<n;i++)for(let j=0;j<2;j++)slimBed(x,[q[0]+pad+j*(w+3*S),q[1]+pad+i*(h+gap),w,h],hot({id:'N'+i+j},'N')||BEDC,k*.7);return}
 const sh=P(sheetOf(g));
 if(g==17){slimSheet(x,sh,k,0,dpr,lift);[17,18].forEach(t=>GB[t].forEach(b=>{const q=P(boxOf(b)),h=hot(b,t),X=q[0]+q[2]/2,Y=q[1]+q[3]/2,R=q[2]*.56;x.fillStyle='#6b522e';x.globalAlpha=.3;LOOK.rr(x,[X-R+.5*k,Y-R+1.4*k,2*R,2*R],R*.34);x.fill();x.globalAlpha=1;x.fillStyle='#fbfdf9';LOOK.rr(x,[X-R,Y-R,2*R,2*R],R*.34);x.fill();x.fillStyle=h||'#e3eae3';x.beginPath();x.arc(X,Y,R*.72,0,7);x.fill()}));return}
 if(g==19){slimSheet(x,sh,k,0,dpr,lift);const q=P(CRQ),n=39;for(let j=0;j<4;j++)for(let i=0;i<n;i++){const w=q[2]/n,h=q[3]/4;x.fillStyle=BEDC;LOOK.rr(x,[q[0]+i*w+.5,q[1]+j*h+.6,w-1,h-1.2-(j==1?S*1.2:0)],1.2);x.fill()}return}
 slimSheet(x,sh,k,HOUSE.includes(g),dpr,lift);const T=[],PHS=[];
 GB[g].forEach(b=>{const a=boxOf(b),f=SLM[g]||.86,z=b.e?[a[0],a[1]+a[3]*(1-f)/2,a[2],a[3]*f]:[a[0]+a[2]*(1-f)/2,a[1],a[2]*f,a[3]],q=P(z),h=hot(b,g);let parts=null;if(h===true){parts=partsOf(b,D).map(p=>({...p,col:LOOK.famOf(p.c)[p.pick?'pick':'grow']}))}slimBed(x,q,typeof h=='string'?h:BEDC,k,parts,b.e);
  const w=b.e?q[3]:q[2];if(o.photo&&h===true&&w>=30){const p=partsOf(b,D)[0];if(p&&p.ph)PHS.push([p.ph,b.e?q[0]+w/2:q[0]+w/2,b.e?q[1]+w/2:q[1]+q[3]-w/2-3,w-7])}
  if(nums&&w>=16.5&&/^\d/.test(b.n))T.push([b.n,b.e?q[0]+12*Math.min(1.4,k*.8):q[0]+w/2,b.e?q[1]+w/2+.5:q[1]+Math.max(11,w*.5),Math.min(22,Math.max(13,w*.36))])});
 PHS.forEach(p=>DOT(x,...p));T.forEach(([t,a,b,z])=>{x.font=LOOK.F(z,660);x.fillStyle='#33443b';x.textAlign='center';x.textBaseline='middle';x.fillText(t,a,b)})};
const GSL=[7,8,0,10,1,2,9,3,11,13,12,4,14,15,5,17,6,16,19,'N'];
// his walk today, along his own drives and paths
const ROUTE=[[1003,457],[944,457],[887,457],[818,457],[435,457],[435,229],[560,229],[560,236],[880,236],[880,256],[904,256],[904,272],[1005,272]];
const AT={1:[998,478],2:[944,478],3:[887,478],4:[818,478],5:[611,212],6:[1005,277]};
const routePath=(S,ox,oy,r=16)=>{const p=ROUTE.map(q=>[(q[0]-ox)*S,(q[1]-oy)*S]);let d=`M${p[0]}`;for(let i=1;i<p.length-1;i++){const[a,b,c]=[p[i-1],p[i],p[i+1]],u=(m,n)=>{const l=Math.hypot(n[0]-m[0],n[1]-m[1]),t=Math.min(r,l/2)/(l||1);return[m[0]+(n[0]-m[0])*t,m[1]+(n[1]-m[1])*t].map(v=>v.toFixed(1))};d+=`L${u(b,a)}Q${b.map(v=>v.toFixed(1))} ${u(b,c)}`}return d+`L${p[p.length-1]}`};
