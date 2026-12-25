// The color sets (round 8). One set of greens for every ground: pale is growing, deep is being picked, white is open. The soil under them is clear, so the ground is seen through it, and the words beside them are light.
const OK=(l,c,h)=>{const a=c*Math.cos(h*Math.PI/180),b=c*Math.sin(h*Math.PI/180),L=(l+.3963377774*a+.2158037573*b)**3,M=(l-.1055613458*a-.0638541728*b)**3,S=(l-.0894841775*a-1.291485548*b)**3;return'#'+[4.0767416621*L-3.3077115913*M+.2309699292*S,-1.2684380046*L+2.6097574011*M-.3413193965*S,-.0041960863*L-.7034186147*M+1.707614701*S].map(v=>Math.round(255*Math.max(0,Math.min(1,v<=.0031308?12.92*v:1.055*Math.max(0,v)**(1/2.4)-.055))).toString(16).padStart(2,'0')).join('')};
const GREENS={TN:{a0:OK(.930,.042,158),a1:OK(.860,.070,158),b0:OK(.912,.048,158),b1:OK(.838,.076,158),m0:OK(.850,.062,159),m1:OK(.745,.095,158),d0:OK(.70,.07,160),d1:OK(.60,.09,158)},
 PICK:{a:OK(.745,.100,158),b:OK(.715,.103,158),m:OK(.600,.110,159),d:OK(.49,.095,159)},NEXT:{a:OK(.955,.022,160),b:OK(.935,.028,160),m:OK(.87,.035,160),d:OK(.66,.05,160)},
 OPEN:{a:'#ffffff',b:OK(.978,.003,160),m:OK(.90,.006,160),d:OK(.70,.01,160),sh:'60,84,70'}};
// the soil: clear glass over the ground. A house is clearer and has its ribs
const PLATE={C:{soil:['rgba(3,30,21,.40)','rgba(3,30,21,.36)','rgba(3,30,21,.34)'],mid:'#1d5a44',house:['rgba(16,70,76,.62)','rgba(14,66,72,.56)','rgba(12,60,66,.52)'],frame:'#ffffff',top:'rgba(0,16,10,.42)',glass:1,rim:'rgba(205,255,232,.20)',ink:'#f2f8f5',mut:'#cfe3d9',sh:'2,22,15',sa:.26,bs:'0,16,10',pit:'0,20,12',hair:'0,20,12',rib:'rgba(214,250,255,.42)',dn:'#d5e6dd',rw:'#eef6f2',nr:'#c3dace',gw:OK(.900,.085,158),nd:'#a9c6b8',ring:'#ffe28a',num2:'#0f3522',pls:'rgba(31,107,65,.12)'},
 // resting: earth with nothing on it, close to the garden's own green, so nothing in it asks for the eye
 REST:{a:OK(.408,.040,166),b:OK(.392,.040,166),m:OK(.46,.045,164),d:OK(.30,.04,164),sh:'0,20,12',lx:.12}};
const DARKW={lt:'#f3f9f6',lm:'#d8e9e0',q1:'#d2e5db',q2:'#d8e9e0',lg:OK(.905,.085,158),rule:'rgba(235,255,245,.28)'};
// the words and buttons that lie on the ground itself, as CSS. so and ho: the same soil and house as solid colors, for the phone's list, which has no ground behind it
const cssOf=g=>({gw:'#f3f9f6',gw2:OK(.900,.085,158),gw3:'#d0e4da',gsh:'0 1px 3px #06241a80',st:'6,32,24',kd:'#ffffff1f',kdh:'#ffffff36',ac:OK(.900,.085,158),acon:'#0c2f21',wh:'#fbfdfc',whc:'#12402c',veil:GROUNDS[g].base,so:`linear-gradient(170deg,${OK(.372,.062,163)},${OK(.338,.056,165)})`,ho:`linear-gradient(170deg,${OK(.420,.052,190)},${OK(.385,.048,192)})`});
// w: {g: the ground, LK: the shape}
const wearOf=w=>({...GREENS,...PLATE,C:{rw:null,...DARKW,...PLATE.C},LK:w.LK||{}}),wearIt=w=>LOOK.wear(wearOf(w));
