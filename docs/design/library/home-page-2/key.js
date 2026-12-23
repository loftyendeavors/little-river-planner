const KEY=[
 ['One job leads','You gave it a 4, and both pages that open with it a 5.'],
 ['The rest, in groups','A short kitchen is now a job here, “Pick 20 lb of cucumbers”, because both drawings with it under Money got a 1.',1],
 ['The dial','A 5, twice now. The other two houses are one line each.'],
 ['Water: the sentence, then the driest zone','Both got a 4.'],
 ['The map, with numbers tied to the list','Your 5. It replaces the quiet map, which got a 2.',1],
 ['The bench from above','A 4. The sowing jobs stay in the list, so they aren’t shown twice.',1],
 ['The problems lead','A 4, as did the scale and the plants. Those two fit in its last line and open from there.',1],
 ['Projected revenue, by itself','A 4, the best of the money set.',1],
 ['Picking, a bar a crop','A 4. On the laptop it lies along the bottom, so all eight crops show.',1],
 ['The phone: work, the house, picking','You gave the five-block page a 5, so the phone follows it. Everything else is one line each, and opens its own page.',1]];
const BOARD=()=>`<div class="board"><h1>The home page, second drawing</h1><p>Made from the 46 drawings you rated. You gave two whole pages a 5: the laptop follows “Work down the left”, and the phone follows “Work leads, five blocks”.</p><div class="two"><div><div class="fr">${LAP(num)}</div><div class="key">${KEY.map((k,i)=>`<div class="${k[2]?'st':''}">${N(i+1)}<b>${k[0]}</b><span>${k[1]}</span></div>`).join('')}</div></div><div class="fr" style="width:390px;border-radius:34px">${PHO(num)}</div></div></div>`;
