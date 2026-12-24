// One tower, alone: the upper six sections planted, the lower five empty
const MIX=(l,p)=>l<2?'expertise':l<3?(p%2?'codex':'expertise'):l<4?'codex':l<6?(l==5&&p%2?'cook':'cecelia'):'';
document.body.style.background='linear-gradient(#f1f5f0,#e4ebe4)';document.body.innerHTML=`<div style="height:2700px;display:flex;justify-content:center;padding-top:50px">${real(MIX,{src:'big',h:2600,g:1.250,floor:1})}</div>`;
