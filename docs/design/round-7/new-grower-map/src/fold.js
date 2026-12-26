// The fold: a garden with more beds side by side than the page has room for is laid in rows, one under the other, as lines of writing are. Nothing else about it changes.
// 1 A row always ends at a full ten: 40, 80, 120. 2 Between one ten and the next lies a wider path. 3 There are as few rows as will do. On a laptop a bed must come out at least 30 px wide: from there on the Map writes the bed's number in it. On a phone, where a bed has no room for its number, 13 px, and each ten says its numbers above it.
// 4 A garden whose beds have room for their names in one row (20 px) is not folded at all. 5 The rows share the height of the page.
// n: beds. aw, ah: the page's room in px. Out: rows, beds in a row, tens, and the sizes in the Map's own units (18.6 from bed to bed)
const foldGarden=(n,aw,ah,o={})=>{const p=18.6,T=14.6,pad=5,path=7,ten=10,lab=o.lab||0,least=o.phone?13:30,w=(per,t)=>2*pad+per*p-(p-T)+(t-1)*path,one=aw/w(n,1);if(one*T>=(o.phone?13:20))return{rows:1};
 let r=2,per,s;for(;;r++){per=Math.ceil(n/r/ten)*ten;s=Math.min(2.4,aw/w(per,per/ten));if(s*T>=least-.5||per<=ten)break}r=Math.ceil(n/per);
 const gap=o.phone?lab:9,L=Math.min(190,(ah/s-2*pad-r*lab-(r-1)*(lab?4:gap))/r);return{rows:r,per,ten,parts:Math.ceil(n/ten),s,L,lab,gap:lab?4:gap,path,W:w(per,per/ten),H:2*pad+r*(L+lab)+(r-1)*(lab?4:gap)}};
// where one ten lies on the card: its own box, with the rim of 5 round its beds
const foldAt=(f,k)=>{const c=f.per/f.ten,x=k%c,y=Math.floor(k/c);return[x*(f.ten*18.6+f.path),f.lab+y*(f.L+f.lab+f.gap),f.ten*18.6-4+10,f.L+10]};
if(typeof module=='object')module.exports={foldGarden,foldAt};
