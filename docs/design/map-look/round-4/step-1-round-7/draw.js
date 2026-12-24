const beds=PLAN['2027-07-08']['Front Field North'];
const pic=(c,o)=>{const D=2,W=1707,near=o.d=='close',far=o.d=='far';LOOK=o.w;const H=near?500:far?150:700;c.width=W*D;c.height=H*D;c.style.width=W+'px';c.style.height=H+'px';const g=c.getContext('2d');g.scale(D,D);ground(g,W,H);
 if(near){const pick=[0,1,2,3,4,8,11].map(i=>beds[i]),p=214,w=p*.56,x=(W-(7*p-(p-w)+68))/2;garden(g,x,70,{beds:pick,p,h:1090,big:1,near:1,ratio:.56,close:1,m:34});return}
 const p=104,w=14*p+p*.56+56,x=(W-w)/2;if(far){const z=garden(g,x,33,{beds,p:18.6,h:72,big:0,near:1,ratio:.6});T(g,'On the whole farm the rows go, and photo and green stay',x+z[0]+22,33+z[1]/2+5,16,500,C.mut,'left');return}
 garden(g,x,68,{beds,p,h:480,big:1,near:1,ratio:.56})};
