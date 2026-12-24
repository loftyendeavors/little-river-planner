// what each picture shows. Finds are examples; beds and crops are his plan on July 5
const FN=gardenOf(JUL5,1),FS=gardenOf(JUL5,2),HA=gardenOf(JUL5,5);
const FO={5:[.22,'Thrips'],9:[.7,'Aphids']};
DRAW.open=(g,W,H)=>wheel(g,W,H,{beds:FN,at:6,top:118,h:318,finds:FO});
DRAW.press=(g,W,H)=>wheel(g,W,H,{beds:FN,at:7,top:118,h:318,finds:FO,spot:.84});
DRAW.voice=(g,W,H)=>wheel(g,W,H,{beds:FN,at:6,top:118,h:318,finds:FO,spot:.16});
DRAW.south=(g,W,H)=>wheel(g,W,H,{beds:FS,at:3,top:118,h:318,finds:{},spot:.5});
DRAW.house=(g,W,H)=>four(g,W,H,{beds:HA,on:'2',top:118,h:318,finds:{3:[.1,'Leaf mold']},spot:.8});
DRAW.lap=(g,W,H)=>straight(g,W,H,{beds:FN,at:6,top:96,h:470,finds:FO,spot:.16});
DRAW.farm=(g,W,H)=>phoneFarm(g,W,H,JUL5,{here:1,finds:{1:'2 finds'},list:[
 [[1],'Front Field North',18,114],[[9],'FF Ext North',250,114],[[2],'Front Field South',18,207],[[3],'FF Extension',250,207],
 [[7],'Berry Patch',18,300],[[8],'Berry Small',164,300],[[11],'Dahlia Garden',260,300],[[10],'Pool Garden',18,394],[[0],'Hill Garden',120,394],
 [[13],'Glass House Gardens',204,422],[[4],'',307,422],[[12],'',204,482],[[14],'',302,510],[[19],'Crates',252,566],
 [[15],'Cuke Tunnel',18,634],[[5],'House A',112,634],[[17,18],'Towers',179,634],[[6],'House B',234,634],[[16],'Raspberries',296,634]]});
// the ways that were turned down (measured in the README)
DRAW.t1=(g,W,H)=>{groundP(g,W,H);plotR(g,4,96,W-8,410,14);const p=(W-24)/15;FN.forEach((b,i)=>B0(g,b,12+p*i+p*.2,118,p*.6,366,{num:11}))};
DRAW.t2=(g,W,H)=>{groundP(g,W,H);plotR(g,4,90,W-8,430,14);const p=(W-24)/8;FN.forEach((b,i)=>B0(g,b,12+p*(i%8)+p*.15,104+(i>7?208:0),p*.7,194,{num:16}))};
DRAW.t3=(g,W,H)=>{groundP(g,W,H);const p=690/15;plotR(g,8,80,W-16,p*15+16,14);FN.forEach((b,i)=>bed(g,b,20,88+p*i+p*.15,p*.7,W-40,{lie:1}))};
