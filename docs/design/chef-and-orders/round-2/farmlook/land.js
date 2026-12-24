// His ground, drawn from shapes instead of a picture: every wall, path and tree where it stands on his own map, sharp at any size.
// drawLand(x, key, S): paints 1180 x 700 of ground at S pixels to one, into a 2D canvas context whose origin is the ground's corner.
const GROUNDS={
 sage:{n:'Fresh green',base:'#d3e2c7',lawn:'#c2d9ae',path:'#f9f7ec',gravel:'#ece9dc',plot:'#dbcdab',hedge:'#98ba92',water:'#94cbdd',rim:'#ffffff',white:'#ffffff',ts:'#3b6143',sh:'#274630',roof:['#b3bfbf', '#a4b1b2', '#c1cccb'],wood:['#a9c5a4', '#b2ccac', '#bcd3b7'],ta:0.17,sa:0.16},
 pale:{n:'Sage paper',base:'#e0e7de',lawn:'#d0ddcd',path:'#f5f6f0',gravel:'#eceee6',plot:'#d9d6c3',hedge:'#b6c9b8',water:'#b2d2d6',rim:'#fafbf8',white:'#fafbf8',ts:'#4d6b58',sh:'#33513f',roof:['#c3cdc6', '#b6c1ba', '#ced7d0'],wood:['#c1d0c2', '#c9d6c9'],ta:0.17,sa:0.16},
 bright:{n:'Bright',base:'#c9deb4',lawn:'#b7d694',path:'#fbf7ea',gravel:'#ece6d6',plot:'#dcc79c',hedge:'#7fae72',water:'#7cc6e2',rim:'#ffffff',white:'#ffffff',ts:'#2f5a35',sh:'#1f3f26',roof:['#a9b6bb', '#98a7ad', '#b9c4c8'],wood:['#96bd8c', '#a0c595'],ta:0.17,sa:0.16},
 straw:{n:'Straw',base:'#f3e8d2',lawn:'#eae1be',path:'#fdf8eb',gravel:'#f6eddc',plot:'#ead6ab',hedge:'#d2d0a3',water:'#b1d7d9',rim:'#fffbf0',roof:['#d7cbb5','#cbbea7','#e0d5c1'],white:'#fffcf5',wood:['#dad7b2','#dfddbc','#e5e2c5'],ts:'#7e7345',ta:.15,sh:'#624d22',sa:.15},
 own:{n:'Your map, quieted',base:'#c8d9c1',lawn:'#bcd5ae',path:'#f3ecdb',gravel:'#e0dbcd',plot:'#d7c598',hedge:'#8fb293',water:'#9bcfe0',rim:'#f7f7ee',roof:['#a2afb5','#94a3ab','#b0bcc1'],white:'#f7f9f2',wood:['#9fbda1','#a8c3a8','#b1caaf'],ts:'#2a523b',ta:.2,sh:'#1b3e2c',sa:.2},
 meadow:{n:'Quiet meadow',base:'#d6e2b2',lawn:'#e1ebc1',path:'#f8f4df',gravel:'#ede8d3',plot:'#dad09b',hedge:'#afc68f',water:'#aad8db',rim:'#fcfcee',roof:['#c7ccbb','#bbc1af','#d1d6c6'],white:'#fdfef6',wood:['#b7ce95','#bfd3a0','#c7daaa'],ts:'#4a6730',ta:.17,sh:'#34501e',sa:.16},
 march:{n:'Early spring',base:'#ebe7dc',lawn:'#dee2ca',path:'#faf6ec',gravel:'#f1ece1',plot:'#ddccb1',hedge:'#c5c9af',water:'#b7d4de',rim:'#fcf9f3',roof:['#ccc8c2','#c1bcb6','#d6d2cc'],white:'#fefcf8',wood:['#d9d0c0','#dfd7c8','#e4ded1'],ts:'#625240',ta:.12,sh:'#4e412e',sa:.14},
 farm:{n:'The farm alone',base:'#e3ece7',lawn:'#d3e3d3',path:'#f8faf7',gravel:'#edf3ed',plot:'#dedbc6',hedge:'#bfd5c5',water:'#b3dadf',rim:'#fbfcfa',roof:['#c7d5cd','#bbcac1','#d2dcd6'],white:'#fcfdfb',wood:null,ts:'#487057',ta:.1,sh:'#2e563e',sa:.14,fade:1},
};
// LIFTED
const drawLand=(x,key,S)=>{const G=GROUNDS[key],al=v=>Math.round(v*255).toString(16).padStart(2,'0'),r=(a,b,w,h,c,q=0)=>{x.fillStyle=c;x.beginPath();x.roundRect(a,b,w,h,q);x.fill()},P=(d,c)=>{x.fillStyle=c;x.fill(new Path2D(d))};
 x.save();x.fillStyle=G.base;x.fillRect(-200,-200,1580,1100);
 [[330,120,420,'#ffffff',.16],[900,560,460,'#ffffff',.12],[620,60,380,G.ts,.05],[80,620,380,G.ts,.06],[1120,180,360,G.ts,.05]].forEach(([a,b,R,c,o])=>{const g=x.createRadialGradient(a,b,0,a,b,R);g.addColorStop(0,c+al(o));g.addColorStop(1,c+'00');x.fillStyle=g;x.fillRect(-200,-200,1580,1100)});
 // the woods: one quiet shape with a soft edge, a little lighter toward its middle. Lawns, drive and paths lie over it with clean edges
 if(G.wood){const w=new Path2D(WOODS.edge);x.save();x.shadowColor=G.ts+al(G.ta*2.4);x.shadowBlur=8*S;x.shadowOffsetX=1.6*S;x.shadowOffsetY=3.6*S;x.fillStyle=G.wood[0];x.fill(w);x.restore();x.save();x.clip(w);x.shadowColor=G.wood[1];x.shadowBlur=26*S;x.fillStyle=G.wood[1];x.fill(new Path2D(WOODS.mid));if(G.wood[2]){x.shadowColor=G.wood[2];x.shadowBlur=60*S;x.fillStyle=G.wood[2];x.globalAlpha=.75;x.fill(new Path2D(WOODS.deep))}x.restore()}
 // lawns
 P('M457 34H806Q838 46 846 78Q856 112 849 150L842 176H757V215H457Z',G.lawn);r(4,400,126,184,G.lawn,8);r(224,398,66,196,G.lawn,6);r(18,166,212,102,G.lawn,8);r(455,244,474,196,G.lawn,8);
 // the road, the drive and the ways. They go on past the edge of his drawing, for a wide or a tall screen
 r(-200,84,215,183,G.path);r(-200,267,201,131,G.path);r(-200,400,206,184,G.lawn);P('M346 1L352 -200H402L386 1ZM405 1V-200H438L442 1ZM408 699L440 900H500L442 699Z',G.path);
 P('M-200 140L0 38L74 0L200 -60H290L164 0Q100 52 0 88L-200 200Z',G.gravel);P('M0 84H15V267H0Z',G.path);
 P('M346 0H386C370 34 367 84 369 150C371 214 384 262 386 336C388 420 388 520 392 588C396 636 428 660 442 700H408C396 670 366 660 357 616C349 566 351 470 348 380C346 306 334 236 330 170C325 100 330 40 346 0Z',G.path);
 P('M405 0H442L445 104L453 184V214H421L415 130Z',G.path);P('M453 215H603V259H511V286Q511 299 498 299H453V441H1050Q1058 441 1058 449V465Q1058 473 1050 473H462Q453 473 453 464V441H416V299H453Z',G.path);
 r(603,228,154,15,G.path);r(591,197,11,20,G.path);r(717,198,14,242,G.path);r(675,240,11,19,G.path);r(754,258,119,182,G.path,2);r(898,250,11,190,G.path);r(855,249,54,11,G.path);[303,357].forEach(y=>{r(731,y,24,11,G.path);r(872,y,27,11,G.path)});
 P('M935 191H1022Q1026 214 1044 222Q1042 250 1066 264Q1070 288 1092 306Q1108 322 1108 344V400Q1104 414 1078 420Q1062 426 1060 440H931V195Q931 191 935 191Z',G.gravel);
 P('M1123 143L1148 122L1180 214V268Q1156 240 1123 143Z',G.path);r(0,267,220,131,G.path,3);
 // plots he doesn't plan in: quiet
 r(68,162,162,106,G.plot,4);r(490,40,245,166,G.plot,4);r(241,397,40,196,G.plot,4);r(764,267,98,164,G.plot,4);[[18,280,194,22],[18,374,194,19],[54,308,31,14],[95,308,31,14],[136,308,31,14],[54,348,31,14],[95,348,31,14],[136,348,31,14],[174,325,19,22]].forEach(q=>r(...q,G.plot,2));r(132,399,25,176,G.hedge,6);
 // things that stand up throw one soft shadow, down and a little right
 const up=(h,f)=>{x.save();x.shadowColor=G.sh+al(G.sa*2.1);x.shadowBlur=h*1.5*S;x.shadowOffsetX=h*.35*S;x.shadowOffsetY=h*S;f();x.restore()};
 r(157,396,65,183,G.rim,3);r(163,402,53,170,G.water,2);up(4,()=>r(167,580,44,62,G.white,2));
 const alone=[[802,168,13],[842,166,13],[707,287,9]];
 up(2.6,()=>{r(604,214,110,16,G.hedge,8);alone.forEach(t=>{x.fillStyle=G.hedge;x.beginPath();x.arc(t[0],t[1],t[2],0,7);x.fill()})});
 // roofs in quiet planes
 up(6,()=>r(512,259,185,99,G.roof[0],1.5));up(5,()=>r(521,357,173,33,G.roof[2],1.5));up(5,()=>r(631,390,49,50,G.roof[0],1.5));r(512,308,185,50,G.roof[1],0);r(631,415,49,25,G.roof[1],1);[[553,328,30,14],[604,318,22,25],[577,364,41,20]].forEach(q=>r(...q,G.white,1.5));
 up(6,()=>r(756,179,104,69,G.roof[0],1.5));P('M756 179H860L828 213H790Z',G.roof[2]);P('M756 248H860L828 213H790Z',G.roof[1]);
 up(4,()=>r(984,289,42,116,G.water,2));x.fillStyle='#ffffff40';for(let y=293;y<402;y+=7)x.fillRect(985,y,40,2.4);
 if(!G.fade)up(5,()=>P('M1148 124L1190 108V236Z',G.roof[0]));if(G.fade){[[0,0,90,0],[1180,0,1080,0],[0,0,0,60],[0,700,0,640]].forEach(q=>{const g=x.createLinearGradient(...q);g.addColorStop(0,G.base);g.addColorStop(1,G.base+'00');x.fillStyle=g;x.fillRect(-200,-200,1580,1100)})}x.restore()};
