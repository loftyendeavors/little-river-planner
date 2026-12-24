// The equipment, one family: the same things as in his own picture of the house (ELEV, growing/round-1/real.js), drawn large.
// 64 x 64. One outline (#5d7072, 3 wide), white metal, blue for what cools, amber for what heats, dark where a thing stands open.
const O_='#5d7072',DK='#4a5b60',BL='#6f9fc4',AM='#e59a35',MT='#fbfcfa';
const ST=`stroke="${O_}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const blade=(n,r,c)=>Array.from({length:n},(_,i)=>`<path transform="rotate(${i*360/n})" d="M0 0C${-.42*r} ${-.2*r} ${-.5*r} ${-.72*r} ${-.12*r} ${-.94*r}C${.3*r} ${-.9*r} ${.36*r} ${-.42*r} 0 0Z" fill="${c}"/>`).join('');
const wave=(x,y,c=AM)=>`<path d="M${x} ${y}c-3 3.200 3 5.200 0 9" fill="none" stroke="${c}" stroke-width="3.200" stroke-linecap="round"/>`;
const unit=(x,y,w,h)=>`<path d="M${x+9} ${y}V5M${x+w-9} ${y}V5" ${ST} fill="none"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${MT}" ${ST}/>`+[0,1,2].map(i=>`<path d="M${x+8} ${y+7.5+i*(h-15)/2}H${x+w-8}" stroke="${AM}" stroke-width="3.600" stroke-linecap="round"/>`).join('');
const SYM={
 // House A from its end, the flap at the ridge standing open
 roof:()=>`<path d="M5 58V41C6 32 20 27 28.500 19C37 27 51 32 52 41V58Z" fill="${MT}"/><path d="M28.500 19C34 24.500 43 28 48 33.500L55 13.500Z" fill="${DK}"/><path d="M5 58V41C6 32 20 27 28.500 19C37 27 51 32 52 41V58Z" ${ST} fill="none"/><path d="M28.500 17.500L58 11" stroke="${BL}" stroke-width="7.500" stroke-linecap="round"/>`,
 // a wall shutter with its blades standing open
 louver:()=>`<rect x="7" y="7" width="50" height="50" rx="4" fill="${MT}" ${ST}/><rect x="13.500" y="13.500" width="37" height="37" fill="${DK}"/>`+[0,1,2,3].map(i=>`<path d="M13.500 ${14.6+i*9.4}H50.500L48 ${20.2+i*9.4}H16Z" fill="#b9d2e6"/>`).join(''),
 // a gas unit heater hung from the roof, warm air under it
 heater:()=>unit(9,14,46,28)+wave(20,48)+wave(32,48)+wave(44,48),
 // the same heater with a thermostat of its own
 backup:()=>unit(6,11,46,28)+wave(15,45)+wave(26,45)+`<circle cx="46" cy="46" r="12.500" fill="${MT}" stroke="#fff" stroke-width="8"/><circle cx="46" cy="46" r="12" fill="${MT}" ${ST}/><path d="M46 46l4.500-5.500" ${ST}/><circle cx="46" cy="46" r="2.400" fill="${O_}"/>`,
 // the fan in its square box
 fan:()=>`<rect x="7" y="7" width="50" height="50" rx="4" fill="#b7c4c3" ${ST}/><circle cx="32" cy="32" r="21" fill="${DK}"/><g transform="translate(32 32)">${blade(5,19.5,'#e9f1f6')}<circle r="3.600" fill="${DK}" stroke="#e9f1f6" stroke-width="2"/></g>`,
 // a boiler on the floor: pipes up, gauge, the burner's window
 boiler:()=>`<path d="M22 12V4M42 12V4" ${ST} fill="none"/><path d="M17 57v3M47 57v3" ${ST}/><rect x="12" y="11" width="40" height="46" rx="5" fill="${MT}" ${ST}/><circle cx="32" cy="23" r="6.500" fill="#fff" ${ST}/><path d="M32 23l2.500-3" stroke="${O_}" stroke-width="2.400" stroke-linecap="round"/><rect x="19.500" y="36" width="25" height="14" rx="3" fill="${DK}"/><path d="M32 37.500c.8 3.200 5 4.300 5 8.200a5 4.300 0 0 1-10 0c0-2 1.100-3 2-4.100.7 1 1.200 1.300 1.800 1.500-.2-2.200 0-4 1.200-5.600Z" fill="${AM}"/>`,
 // the bell is quiet, like the rest, until it rings; ringing is the same bell in orange
 alarm:(on)=>{const c=on?'#c8400c':O_;return`<path d="M32 7V12" stroke="${c}" stroke-width="5" stroke-linecap="round"/><path d="M25 51a7 7 0 0 0 14 0Z" fill="${c}"/><path d="M12 47c5-4.500 5.500-9.500 5.500-18a14.500 14.500 0 0 1 29 0c0 8.500.5 13.500 5.500 18Z" fill="${on?c:MT}" stroke="${c}" stroke-width="3" stroke-linejoin="round"/>`}};
const sym=(k,s=48)=>`<svg viewBox="0 0 64 64" style="width:${s}px;height:${s}px;display:block;flex:none">${SYM[k]()}</svg>`;
