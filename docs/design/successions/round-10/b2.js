const FN={first:185,last:248};
const C=CROPS.bean,F=CROPS.fennel,V={v:'Dawson'},S7={want:7,first:192,last:269},S13={want:13,first:185,last:269},W=839,P=(C,S,L,o={})=>`<div class="cs9" style="width:${W}px">${picture(C,S,L,{W,LL:196,w0:o.w0??4,w1:o.w1??22,...o})}</div>`;
const st=(t,q,b)=>`<div><h3>${t}</h3><p class="qq">${q}</p>${b}</div>`,gk=t=>`<span class="ky g">${t}</span>`,wk=(t)=>`<span class="ky w">${t}</span>`;
const L7=propose(C,S7,C.own,V),L13=propose(C,S13,C.own,V),SE={want:7,first:W0+28,last:269},LE=propose(C,SE,C.own,V),e0=Math.min(...C.beds.flatMap(b=>Object.values(b.day).map(d=>d[1])));
const SF={want:7,first:192,last:290},LF=propose(C,SF,C.own,V).map((s,i,A)=>i==A.length-1?{...s,day:s.day+14}:s);
const tr=oneMore(C,S7,C.own,{only:'Front Field Extension 1',v:'Dawson'}),TK=C.at['Front Field South 1'].held[0];
const Sf={want:36,first:FN.first,last:FN.last},Lf=F.own,Lf0=F.own;

document.body.innerHTML=`<div class="sheet"><h1>Successions: everything it has to handle</h1><p class="lead">At the size you would see, on your own beds. The words change, the picture never does.</p>
<div class="gd2" style="margin-top:36px">
${st('Nothing yet','Scout’s pale figures come from last season’s orders. Press one to keep it.'.replace('last season’s orders','what July gives you'),`<div class="cs9" style="width:${W}px;padding-top:12px"><div style="display:flex;padding-left:4px">${fld('A week','7<small>lb</small>','','',{pen:1})}${fld('First week','Jul 12','','',{dt:1,pen:1})}${fld('Last week','Sep 27','','',{dt:1,pen:1})}</div>${picture(C,S7,[],{W,LL:196,w0:4,w1:22,say:'No beans yet',right:gk('Find beds'),plus:0,emptyH:12})}</div>`)}
${st('A gap that can’t be filled','It says why, and offers the first week that works.',P(C,SE,LE,{w0:3,w1:21,right:wk(`Start ${dS(WK(Math.ceil((e0-W0)/7)))}`),say:`No beans before ${dL(e0)}`,sub:'open ground starts too late'}))}
${st('Too much','Dark is more than you asked. Press it to see which sowings make it.',P(C,S7,C.own,{right:gk('Even it out')}))}
${st('The last sowing before frost','Its picking runs into the first frost. The weeks it can’t fill stay pale or empty.',P(C,SF,LF,{w0:7,w1:25,right:wk('A week earlier'),say:'Nothing the week of October 11'}))}
${st('Pointing at an open bed','It is tried in the picture. Move away and it is gone.',P(C,S7,[...C.own,{...tr,ghost:1}],{more:1}))}
${st('Pressing a bed that is taken','It says by what, and until when.',`<div class="cs9" style="width:${W}px;display:flex;align-items:center;gap:14px;padding:16px 20px">${pic('contessa',44)}<span class="g1"><b style="font:640 17px/22px IS;display:block">${cn9(TK.c)} are in Front Field South 1 until ${dL(TK.e)}</b><span class="mut">Front Field South 6 is open all season</span></span>${wk('Leave it')}${gk('Use South 6')}</div>`)}
${st('A sowing pressed','Each key moves the bar and the weeks at once.',P(C,S7,L7,{sel:L7[1].id,right:gk(`Put ${changes(L7)} changes in the plan`),ed:`${wk(ico('l',16)+'A week earlier')}${wk('A week later'+ico('r',16))}${wk('Another bed')}${wk('Take it out')}`}))}
${st('Several varieties','Each bar carries its own photo. Press one to change it.',P(C,S7,L7,{sel:L7[2].id,ed:['Dawson','Affirmed','Dragon’s Tongue'].map((q,i)=>`<span class="ky ${L7[2].v==q.replace('’',"'")?'on':'w'}" style="padding-left:7px!important">${pic(['dawson','affirmed','dragon'][i],28)}${q}</span>`).join('')}))}
</div>
<div style="margin-top:40px"><div class="gd2" style="grid-template-columns:1fr">${st('Started in the nursery','Your fennel. The dashed piece is its time in trays, and the trays are counted.',`<div class="cs9" style="width:1707px">${picture(F,Sf,Lf,{W:1707,sub:totals(F,Lf),right:`<span class="ky w">${ico('tray',18)}${Lf.reduce((n,s)=>n+(F.at[s.bed].l>30?2:1),0)} trays of 128</span>${changes(Lf)?gk(`Put ${changes(Lf)} change${changes(Lf)>1?'s':''} in the plan`):''}`})}</div>`)}</div></div>
<div style="margin-top:40px"><h3 style="font:680 21px/28px IS">Two versions side by side</h3><p style="font-size:17px;line-height:24px;color:#3c4c44;margin-bottom:10px">Set one aside, try another, press A or B.</p><div class="gd2">${P(C,S7,L7,{right:`<span class="ky on">A</span><span class="ky w">B</span>`,sub:totals(C,L7)})}${P(C,S13,L13,{right:`<span class="ky w">A</span><span class="ky on">B</span>`,sub:totals(C,L13)})}</div></div>
</div>`;
