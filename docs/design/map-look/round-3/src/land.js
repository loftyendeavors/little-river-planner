// His ground, drawn from shapes instead of a picture: every wall, path and tree where it stands on his own map, sharp at any size.
// drawLand(x, key, S): paints 1180 x 700 of ground at S pixels to one, into a 2D canvas context whose origin is the ground's corner.
const GROUNDS={
 sage:{n:'Sage paper',base:'#e0e7de',lawn:'#d0ddcd',path:'#f5f6f0',gravel:'#eceee6',plot:'#d9d6c3',hedge:'#b6c9b8',water:'#b2d2d6',rim:'#fafbf8',roof:['#c3cdc6','#b6c1ba','#ced7d0'],white:'#fafbf8',wood:['#c1d0c2','#c9d6c9','#d0dccf'],ts:'#4d6b58',ta:.15,sh:'#33513f',sa:.15},
 straw:{n:'Straw',base:'#efe7d6',lawn:'#e5dec3',path:'#fbf7ed',gravel:'#f3ecdf',plot:'#e2d3b3',hedge:'#cccba9',water:'#b6d3d4',rim:'#fdfaf2',roof:['#d3cab9','#c7bdab','#dcd4c5'],white:'#fefcf6',wood:['#d5d3b7','#dbd9c0','#e1dfc9'],ts:'#776f4c',ta:.15,sh:'#5a4a2a',sa:.15},
 own:{n:'Your map, quieted',base:'#c9d6c4',lawn:'#bdd0b3',path:'#f0ebde',gravel:'#dedacf',plot:'#cfc2a0',hedge:'#93ae96',water:'#a3cbd8',rim:'#f6f6ef',roof:['#a4aeb3','#97a2a8','#b2bbbf'],white:'#f7f8f3',wood:['#a3b9a4','#abc0ab','#b4c7b2'],ts:'#2f4d3c',ta:.2,sh:'#1f3a2c',sa:.2},
 meadow:{n:'Quiet meadow',base:'#d3dcb8',lawn:'#dee6c6',path:'#f5f2e2',gravel:'#eae6d6',plot:'#d2cba3',hedge:'#aebf96',water:'#b0d3d5',rim:'#fafaf0',roof:['#c6cabd','#babfb1','#d0d4c8'],white:'#fcfdf7',wood:['#b6c79c','#becda6','#c6d4b0'],ts:'#4a6037',ta:.17,sh:'#354a24',sa:.16},
 march:{n:'Early spring',base:'#e9e6de',lawn:'#dcdfcd',path:'#f8f5ee',gravel:'#efebe3',plot:'#d8cbb6',hedge:'#c3c6b2',water:'#bcd2d9',rim:'#fbf9f4',roof:['#cbc8c3','#c0bcb7','#d5d2cd'],white:'#fdfcf9',wood:['#d6cfc3','#dcd6cb','#e2ddd3'],ts:'#5e5244',ta:.12,sh:'#4a4032',sa:.14},
 farm:{n:'The farm alone',base:'#e4ebe7',lawn:'#d5e1d5',path:'#f8faf7',gravel:'#eef2ee',plot:'#dbd9c9',hedge:'#c2d2c6',water:'#b8d6da',rim:'#fbfcfa',roof:['#c9d3cd','#bdc8c1','#d3dbd6'],white:'#fcfdfb',wood:null,ts:'#4d6b58',ta:.1,sh:'#33513f',sa:.14,fade:1},
};
const drawLand=(x,key,S)=>{const G=GROUNDS[key],al=v=>Math.round(v*255).toString(16).padStart(2,'0'),r=(a,b,w,h,c,q=0)=>{x.fillStyle=c;x.beginPath();x.roundRect(a,b,w,h,q);x.fill()},P=(d,c)=>{x.fillStyle=c;x.fill(new Path2D(d))};
 x.save();x.fillStyle=G.base;x.fillRect(0,0,1180,700);
 [[330,120,420,'#ffffff',.16],[900,560,460,'#ffffff',.12],[620,60,380,G.ts,.05],[80,620,380,G.ts,.06],[1120,180,360,G.ts,.05]].forEach(([a,b,R,c,o])=>{const g=x.createRadialGradient(a,b,0,a,b,R);g.addColorStop(0,c+al(o));g.addColorStop(1,c+'00');x.fillStyle=g;x.fillRect(0,0,1180,700)});
 // the woods: one quiet shape with a soft edge, a little lighter toward its middle. Lawns, drive and paths lie over it with clean edges
 if(G.wood){const w=new Path2D(WOODS.edge);x.save();x.shadowColor=G.ts+al(G.ta*2.4);x.shadowBlur=8*S;x.shadowOffsetX=1.6*S;x.shadowOffsetY=3.6*S;x.fillStyle=G.wood[0];x.fill(w);x.restore();x.save();x.clip(w);x.shadowColor=G.wood[1];x.shadowBlur=26*S;x.fillStyle=G.wood[1];x.fill(new Path2D(WOODS.mid));x.restore()}
 // lawns
 P('M457 34H806Q838 46 846 78Q856 112 849 150L842 176H757V215H457Z',G.lawn);r(4,400,126,184,G.lawn,8);r(224,398,66,196,G.lawn,6);r(18,166,212,102,G.lawn,8);r(455,244,474,196,G.lawn,8);
 // the road, the drive and the ways
 P('M0 38L74 0H164Q100 52 0 88Z',G.gravel);P('M0 84H15V267H0Z',G.path);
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
 if(!G.fade)up(5,()=>P('M1148 124L1190 108V236Z',G.roof[0]));if(G.fade){[[0,0,90,0],[1180,0,1080,0],[0,0,0,60],[0,700,0,640]].forEach(q=>{const g=x.createLinearGradient(...q);g.addColorStop(0,G.base);g.addColorStop(1,G.base+'00');x.fillStyle=g;x.fillRect(0,0,1180,700)})}x.restore()};
