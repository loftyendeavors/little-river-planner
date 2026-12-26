"""python3 ground.py: the two stand-in grounds, pale and flat: ground-example.svg (a made-up farm, 560 x 440 ft, the garden's middle at 226,112) and ground-his.svg (the front of his drawn map, on its own 1180 x 700 places).
A real picture from above has to take the place of ground-example.svg: same name in page.js, its size in feet beside it."""
F='#dee1d8';W='#cdd4ca';F2='#e6e7e0';Y='#e6e5de';L='#f6f3ec';RD='#d2d8d5';R1='#bcc8c4';R2='#c9d3cf';B1='#cdb5a8';B2='#dac6bb';G1='#e9efee';G2='#f6f9f8';P='#c2d6dd'
sh='<filter id="s" x="-20%" y="-20%" width="150%" height="150%"><feDropShadow dx="1.2" dy="1.6" stdDeviation="1.4" flood-color="#1b3a2a" flood-opacity=".22"/></filter>'
roof=lambda x,y,w,h,a,b:f'<g filter="url(#s)"><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{a}"/><rect x="{x}" y="{y}" width="{w}" height="{h/2}" fill="{b}"/></g>'
open('ground-example.svg','w').write(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 440" width="560" height="440"><defs>{sh}</defs><rect width="560" height="440" fill="{W}"/>
<g transform="translate(226 112) rotate(-6)"><path d="M-300-84H-64V46H-300Z" fill="{F2}"/><path d="M-44-66H132V38H-44Z" fill="{F}"/><path d="M-44 44H190V132H-44Z" fill="{Y}"/><path d="M-300 52H-64V132H-300Z" fill="{F}"/>
<path d="M-54-240V150M-54 116Q-54 104-42 104H82" fill="none" stroke="{L}" stroke-width="11"/><path d="M-360 147H420" stroke="{RD}" stroke-width="22"/>
{roof(38,64,44,30,B1,B2)}{roof(-26,68,36,26,R1,R2)}{roof(102,66,52,26,G1,G2)}<ellipse cx="136" cy="114" rx="26" ry="13" fill="{P}"/></g></svg>''')
open('ground-his.svg','w').write(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1180 700" width="1180" height="700"><defs>{sh}</defs><rect width="1180" height="700" fill="{W}"/>
<path d="M453 36H815C842 44 856 80 852 120C850 160 862 200 860 248H453Z" fill="{F}"/><path d="M730 243H860V340H730Z" fill="{F}"/>
<path d="M340 0H384C366 40 366 90 367 150C372 210 384 260 387 340H340Z" fill="{L}"/><path d="M407 0H442L444 100 450 170 453 213H418L411 150Z" fill="{L}"/>
<path d="M453 216H590V198H601V229H716V200H731V229H756V243H731V340H716V243H603V259H511V290L500 299H453Z" fill="{L}"/>
<rect x="488" y="51" width="249" height="147" rx="3" fill="{F2}"/>
{roof(511,259,186,100,R1,R2)}{roof(756,179,104,69,R1,R2)}</svg>''')
