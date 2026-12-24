//use trays.js
//use pages.js
const N='../nursery/nursery-phone.webp',two=(a,b)=>`<div class="pr2">${a}${b}</div>`;
board('Nursery at the bench, and late work','The phone you kept, on the shared parts. For wet hands: large trays, large keys, one press a tray.',
sec('January 18, your first sowing',across(cap('The day’s trays',P1()),cap('One tray',P2(),'Press a row'),cap('Stopped part-way',P3()),cap('She reads, you sow',P7()),cap('Get ready',P4()))),
sec('',across(two(cap('Scout offers, once',P5(),'April 12'),cap('Many trays alike',P6())),two(cap('Late, on the phone',P8()),cap('One press later',P9())))),
sec('A sowing not done on its day',`<div class="across">${LATE()}<div class="say">${[['Out March 4','in place of March 1: what waiting costs, before you press.'],['Sown today','saves it on today’s date and moves its own days. Undo takes both back.'],['Sown Monday','is for the one you did and forgot to mark. Nothing moves.']].map(x=>`<p><b>${x[0]}</b> ${x[1]}</p>`).join('')}</div></div>`,'Tray 3, still open on Thursday'),
sec('The page you kept',across(kept(N,1030,325,1390,860,.5),kept(N,40,1355,2380,860,.5))),
'<p class="eg">From your plan: the varieties, sowing days, crates and the trays of February 1. Worked out from it: January 18’s seeds and rows, in trays of 128, the mix, and March 4. Examples: what is sown, late or said.</p>');
