// What each widget says on three of his days. R = his own figures, M = made up. See README.md for the source of each.
// Days: A = Monday, April 12, 2027; J = Thursday, July 8, 2027; W = Monday, January 11, 2027.
const PICKS=[ // his forecast for the week of July 5 and by Wednesday night (R); picked by then (M); price (R)
 ['Cucumbers','lb',198,107,40,2.25,'deltastar'],['Peppers','lb',29,7,4,4.75,'mellow'],['Tomatoes','lb',127,51,54,4.42,'kardinata'],['Carrots','lb',52,22,22,3.75,'goldstar'],['Kale','bunches',42,18,18,3,'chameleon'],['Fennel','each',36,12,12,3.25,'fennel'],['Basil','lb',7,6,6,12,'renee']];
const BACK=Math.round(PICKS.reduce((n,c)=>n+(c[3]-c[4])*c[5],0));
const BHOT=[62,62,61,61,60,60,70,76,87,101,105,105,104,99,98,87,74,67,62,62]; // House B by the hour, midnight to 7 pm, April 12, 2026 (R)
const BJUL=[66,65,65,65,65,66,67,72,77,81,83,84,85,86,91,89,85,82,78,71];   // the same, July 8, 2026 (R)
const NIGHTS=[3.5,0,0,2,1,9,11]; // wet hours on the leaves, House A, the seven nights to July 8, 2026 (R)
const DRY=[78,68,58,54,52,49,72]; // Front Field South, share of water left (M)
const MONTHS1=[['A',116],['M',5735],['J',13014],['J',21323],['A',21912],['S',17856],['O',14245],['N',5592],['D',2141]]; // R
const SEASON=101934,TODATE=23072,SOLD=22480; // R, R, M
const GAPS=[['Radish','May 24','Sep 13',16,'donato'],['Turnips','Jun 28','Oct 25',17,'hakurei'],['Carrots','Aug 2','Sep 13',6,'goldstar'],['Bush bean','Aug 2','Aug 30',4,'dragon']]; // R, from the forecast by week
const SEED={W:[['cannes','Cannes Mix II-III','Jan 18',384,0],['potomac','Potomac Mix Custom','Jan 18',128,0],['stoxrose','StoX Deep Rose','Jan 18',96,0],['amai','Amai','Feb 1',56,0],['sunpeach','Sunpeach','Feb 1',15,0]],A:[['spicy','Spicy Greens','today',3840,0],['M','Marigold','today',1200,0],['R','Red Vein Sorrel','today',800,0],['P','Purple Basil','today',300,0],['T','Thai Basil','today',300,0]],J:[['salanova','Expertise Salanova','today',385,250]]}; // R
