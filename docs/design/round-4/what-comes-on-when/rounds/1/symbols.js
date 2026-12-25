// The equipment, one family: the same things as in his own picture of the house (ELEV, growing/round-1/real.js), drawn large.
// 64 x 64. One outline (#5d7072, 3.4 wide), white metal, blue for what cools, amber for what heats, dark where a thing stands open.
const O_='#5d7072',DK='#4a5b60',BL='#6f9fc4',AM='#e59a35',MT='#fbfcfa';
const ST=`stroke="${O_}" stroke-width="3.400" stroke-linejoin="round" stroke-linecap="round"`;
const blade=(n,r,c)=>Array.from({length:n},(_,i)=>`<path transform="rotate(${i*360/n})" d="M0 0C${-.42*r} ${-.2*r} ${-.5*r} ${-.72*r} ${-.12*r} ${-.94*r}C${.3*r} ${-.9*r} ${.36*r} ${-.42*r} 0 0Z" fill="${c}"/>`).join('');
const wave=(x,y,c=AM)=>`<path d="M${x} ${y}c-4 4 4 7 0 11.500" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`;
const unit=(x,y,w,h)=>`<path d="M${x+11} ${y}V3M${x+w-11} ${y}V3" ${ST} fill="none"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${MT}" ${ST}/>`+[0,1,2].map(i=>`<path d="M${x+9} ${y+7.5+i*(h-15)/2}H${x+w-9}" stroke="${AM}" stroke-width="4" stroke-linecap="round"/>`).join('');
const SYM={
 // House A from its end; at the ridge a flap of the roof stands open, held by its arm
 roof:()=>{const h='M5 60V43C6 34 19 29 27 19C35 29 48 34 49 43V60Z';return`<path d="M27 18L45 33L55 13Z" fill="${DK}"/><path d="${h}" fill="${MT}" ${ST}/><path d="M27 16.500L57 9" stroke="${O_}" stroke-width="11.500" stroke-linecap="round"/><path d="M27 16.500L57 9" stroke="#9cc4e4" stroke-width="5.400" stroke-linecap="round"/>`},
 // a wall shutter in its frame: three broad blades tipped open, dark between them
 louver:()=>`<rect x="5" y="5" width="54" height="54" rx="6" fill="${MT}" ${ST}/><rect x="12" y="12" width="40" height="40" rx="1.500" fill="${DK}"/>`+[0,1,2].map(i=>`<path d="M12 ${13+i*13.2}H52V${15.500+i*13.2}L47.500 ${22+i*13.2}H16.500L12 ${15.500+i*13.2}Z" fill="#9cc4e4"/>`).join(''),
 // a gas unit heater hung from the roof, warm air under it
 heater:()=>unit(5,11,54,28)+wave(17,46)+wave(32,46)+wave(47,46),
 // the same heater with a thermostat of its own
 backup:()=>unit(5,11,54,28)+`<circle cx="44" cy="45" r="14" fill="${MT}" stroke="#fbe8dc" stroke-width="9"/><circle cx="44" cy="45" r="13.500" fill="${MT}" ${ST}/><path d="M44 45l5-6.500" ${ST}/><circle cx="44" cy="45" r="2.800" fill="${O_}"/>`,
 // the fan in its square box
 fan:()=>`<rect x="7" y="7" width="50" height="50" rx="4" fill="#b7c4c3" ${ST}/><circle cx="32" cy="32" r="21" fill="${DK}"/><g transform="translate(32 32)">${blade(5,19.5,'#e9f1f6')}<circle r="3.600" fill="${DK}" stroke="#e9f1f6" stroke-width="2"/></g>`,
 // a boiler on the floor: pipes up, gauge, the burner's window
 boiler:()=>`<path d="M22 12V4M42 12V4" ${ST} fill="none"/><path d="M17 57v3M47 57v3" ${ST}/><rect x="12" y="11" width="40" height="46" rx="5" fill="${MT}" ${ST}/><circle cx="32" cy="23" r="6.500" fill="#fff" ${ST}/><path d="M32 23l2.500-3" stroke="${O_}" stroke-width="2.400" stroke-linecap="round"/><rect x="19.500" y="36" width="25" height="14" rx="3" fill="${DK}"/><path d="M32 37.500c.8 3.200 5 4.300 5 8.200a5 4.300 0 0 1-10 0c0-2 1.100-3 2-4.100.7 1 1.200 1.300 1.800 1.500-.2-2.200 0-4 1.200-5.600Z" fill="${AM}"/>`,
 // the bell is quiet, like the rest, until it rings; ringing is the same bell in orange
 alarm:(on)=>{const c=on?'#c8400c':O_;return`<path d="M32 4.500V9" stroke="${c}" stroke-width="5.500" stroke-linecap="round"/><path d="M24 53a8 8 0 0 0 16 0Z" fill="${c}"/><path d="M9.500 49c5.500-5 6-10.500 6-19.500a16.500 16.500 0 0 1 33 0c0 9 .5 14.500 6 19.500Z" fill="${on?c:MT}" stroke="${c}" stroke-width="3.400" stroke-linejoin="round"/>`}};
const sym=(k,s=48)=>`<svg viewBox="0 0 64 64" style="width:${s}px;height:${s}px;display:block;flex:none">${SYM[k]()}</svg>`;
