const KEY=[
 ['One job leads','You gave it a 4. The most urgent job is the largest thing on the page.'],
 ['The rest, in groups','Your note on the list: better “if things were grouped”. Now Also late, Today, Suggested. A suggestion points to its picture, and is accepted there.'],
 ['The dial','Your only 5. It shows House A because that house has a suggestion. The other two are one line each.'],
 ['Water: the sentence, then the driest zone','Both got a 4, so the laptop has both. Water’s own tile got one too, and stays on the Water page. The phone keeps the sentence and the count.'],
 ['Picking, a bar a crop','You gave it a 4. The black mark is where last night should have been.'],
 ['Problems from the walk','Rows with a photo and what to do next.',1],
 ['Money','Three figures and the kitchen that is short.',1],
 ['The quiet map','Only the beds in trouble have color.',1],
 ['Nursery','What is to sow and the room left for it.',1],
 ['The phone stops here','Your note on Everything: “too much one page for mobile”. So the walk, money, nursery and map are one line each, and open their own page.']];
const BOARD=()=>`<div class="board"><h1>The home page, first drawing</h1><p>Made from the 23 drawings you have rated. Where a set isn’t rated yet, I put in the one closest to what you have liked so far, and marked it.</p><div class="two"><div><div class="fr">${LAP(num)}</div><div class="key">${KEY.map((k,i)=>`<div class="${k[2]?'st':''}">${N(i+1)}<b>${k[0]}</b><span>${k[1]}</span></div>`).join('')}</div></div><div class="fr" style="width:390px;border-radius:34px">${PHO(num)}</div></div></div>`;
