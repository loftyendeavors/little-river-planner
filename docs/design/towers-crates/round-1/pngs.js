// the pictures other parts may use, clear ground. Each box is saved by pngs.py under its name
const W=(n,h)=>`<div class="px" id="${n}" style="display:inline-block;padding:6px;margin:4px">${h}</div>`,fl=(v,g=1.200)=>()=>v?v:'';
const H=[1300,480,160,64];let h='';for(const[n,f,g]of[['empty',()=>'',1],['expertise',()=>'E',1.200],['cook',()=>'K',1.200],['codex',()=>'C',1.200],['cecelia',()=>'Y',1.200],['basil',()=>'B',1.500],['mixed',byLevel([['E',3],['K',3],['C',3],['Y',2]]),1.200],['half-planted',(l)=>l<6?'E':'',1.200],['opposite',opp('G'),1.600],['opposite-low-empty',opp1('G'),1.600]])for(const z of H)h+=W(`tower-${n}-${z}`,TW(f,{h:z,vw:78,up:6,g}));
for(const[n,v]of[['empty',''],['expertise','E'],['cook','K'],['codex','C'],['cecelia','Y'],['basil','B']])for(const z of[260,96,40])h+=W(`from-above-${n}-${z}`,lid(v,z,{cm:v=='B'?17:21}));
for(const v of['E','K','C','Y','B'])h+=W(`plant-${VAR[v].s}`,`<img src="${A.plants[VAR[v].s].img}">`);for(const v in FL)h+=W(`flower-${FL[v].s}`,`<img src="${CA[FL[v].s]}">`);
const G=f=>grid(6,4,4,f),C3={'tall-in-middle':G((i,j)=>i>0&&i<5&&j>0&&j<3?'N':(j==0?i:j==3?i+1:j)%2?'S':'P'),stripes:G(i=>'NPS'[i>>1]),halves:G(i=>i<3?'P':'S'),empty:[]};for(const n in C3)for(const S of[24,8])h+=W(`crate-${n}-${S*24}`,crate(C3[n],S));
document.body.innerHTML=h;
