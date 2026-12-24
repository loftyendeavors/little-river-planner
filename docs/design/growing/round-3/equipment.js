// One hand for all equipment: 40 x 40, upright, one line weight, one green, a pale fill (as map-look/round-4/step-1-round-4/icons.js). [what is filled, what is only a line]
const EQ={
// a gas unit heater, hung from the roof, blowing down
heater:['M7 11.500a2 2 0 0 1 2-2h22a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2Z','M13 9.500V3.500M27 9.500V3.500M12 15h16M12 21h16M12.500 31c-2 2.200 2 3.300 0 5.500M20 31c-2 2.200 2 3.300 0 5.500M27.500 31c-2 2.200 2 3.300 0 5.500'],
// the same heater with the thermostat of its own
backup:['M7 9.500a2 2 0 0 1 2-2h22a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2Z','M13 7.500V3M27 7.500V3M12 13h16M12 19h5','M36.500 28A8.500 8.500 0 1 1 19.500 28A8.500 8.500 0 1 1 36.500 28','M28 28l3.200-3.600'],
// the house from its end, the flap at the ridge lifted on its arm
roof:['M4 36.500V22C4.500 17.500 12 15 18 10.500C24 15 31.500 17.500 32 22V36.500Z','M18 10.500L36 5.500M27.500 16V8M13.500 36.500V27h9v9.500'],
// a wall shutter, its blades standing open
louver:['M6 5.500h28v29H6Z','M11.500 13L28.500 9V12L11.500 16ZM11.500 21L28.500 17V20L11.500 24ZM11.500 29L28.500 25V28L11.500 32Z'],
// the fan in its square box
fan:['M6 6h28v28H6Z','M31.500 20A11.500 11.500 0 1 1 8.500 20A11.500 11.500 0 1 1 31.500 20M20 20C16.500 17 16.800 12.500 20 11.500C23.200 12.500 23.500 17 20 20ZM20 20C24.300 18.500 28 21 27.400 24.300C24.900 26.600 20.900 24.400 20 20ZM20 20C19.100 24.400 15.100 26.600 12.600 24.300C12 21 15.700 18.500 20 20Z'],
// a floor boiler: water pipes up, the burner's window
boiler:['M9 12.500a2 2 0 0 1 2-2h18a2 2 0 0 1 2 2V34H9Z','M15 10.500V4H9.500M25 10.500V4h5.500M12.500 34v2.500M27.500 34v2.500M14 15.500h12M20 19.800c.6 2.800 4 4 4 7.200a4 4 0 0 1-8 0c0-1.600.9-2.500 1.700-3.400.5.800 1 1.100 1.500 1.200-.1-1.800-.2-3.500.8-5Z'],
alarm:['M9 29.500c2.600-2.800 3-5.800 3-11.500a8 8 0 0 1 16 0c0 5.700.4 8.700 3 11.500Z','M20 10V6.500M16.500 33.500a3.700 3.700 0 0 0 7 0M6.500 17c0-3.500 1.200-6.300 3.300-8.500M33.500 17c0-3.500-1.200-6.300-3.300-8.500'],
// drying: damp air lifted out through the open roof
dry:['M15 14.500c3.600 5 6.500 8.600 6.500 12.700a6.500 6.500 0 0 1-13 0c0-4.100 2.900-7.700 6.500-12.700Z','M28.500 34V7M23.500 12l5-5.500 5 5.500'],
// rain and wind
rain:['M11.500 23.500a6 6 0 0 1-.6-12A8.500 8.500 0 0 1 27 10a6.800 6.800 0 0 1 1.500 13.500Z','M13 28l-2 6M20.500 28l-2 6M28 28l-2 6'],
// the irrigation controller on its wall
clock:['M7 7.500a2 2 0 0 1 2-2h22a2 2 0 0 1 2 2V32H7Z','M12 11h16v7.500H12ZM13 25h.01M20 25h.01M27 25h.01M14 32v4M20 32v4M26 32v4']};
const eq=(k,s=40,o={})=>{const e=EQ[k],w=o.w||(s>=36?1.9:s>=28?2.2:2.5);return`<svg viewBox="0 0 40 40" class="eq" style="width:${s}px;height:${s}px;display:block;flex:none" fill="none" stroke="${o.c||'#2b5b42'}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${e[0]}" fill="${o.f||'#f3f8f0'}"/><path d="${e[1]}"/>${e[2]?`<path d="${e[2]}" fill="#fff"/><path d="${e[3]}"/>`:''}</svg>`};
