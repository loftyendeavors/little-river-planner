// His forecast by crop and week and projected revenue, from the shared kit (his plan, read December 23, 2026)
const FC=`eggplant|Asian Eggplant|p|lb|252|1069|1|2|13|4.7 16*15 2.3
renee|Basil|p|lb|109|1302|2|18|7|6.1 6.6*12 6.1 5.7*3
ouachita|Blackberry|p|lb|85|595|3|3|19|7.1 9.9*7 8.5
nabai|Bok Choy|p|each|135|270|1|1|28|26 45*2 19
dragon|Bush bean|p|lb|86|432|3|4|12|1 7.2*2 6.2 0*4 1 21 22 21 1
caraflex|Cabbage|p|heads|314|1256|3|3|26|22 65 105 83 40
goldstar|Carrots|p|lb|446|1674|5|8|9|9.3 13 43 52 47 39 20 0*6 13 17 33 41 43 39 22 13 1.9
deltastar|Cucumber|p|lb|3740|8415|7|8|6|97 136*2 142 159 295 198 159*2 152 254 193*5 191 136*5 19
fennel|Fennel|p|each|347|1127|1|3|12|36 42*2 6.1 36 42*2 32 31*2 4.4
chameleon|Kale|p|bunches|1080|3240|1|2|3|12 42*12 24 0*3 12 42*12 24
kohlrabi|Kohlrabi|p|lb|43|86|1|1|24|3.1 22 19
salanova|Lettuce|p|heads|6523|17939|3|170|5|265*10 351*2 265*12
tropea|Onion|p|lb|365|729|2|4|14|36 48 50 14 38 36*2 0 36*3
laica|Parsley|p|bunches|292|729|2|2|4|2.4 17*17
mellow|Pepper|p|lb|984|4675|3|5|7|15*5 29 46*16 20 15*7 11
adirondack|Potato|p|lb|374|842|4|4|13|27 187 160
donato|Radish|p|lb|188|940|5|11|3|27 50 2.2 0*16 3.8 34 37 24 8.9
anne|Raspberry|p|lb|110|877|4|6|18|2.4 5.6*4 7.7 8.5*7 5.3 2.9*4 0.4
aji|Seasoning Pepper|p|lb|26|204|1|1|14|1.3 3*8 0.4
snap|Snap pea|p|lb|9|54|1|1|9|0.9 3*2 2.1
sparky|Tomato, cherry|p|lb|547|3284|6|7|5|0.4 5.8 8.1*3 9.7 12 20 25*16 11 8.1*7 5.8
amalfi|Tomato, determinate|p|lb|330|661|2|2|15|15 33*9 19
amai|Tomatoes, grape|p|lb|663|3978|4|7|5|0.4 5 8.1*4 16 26 32*16 12 8.1*7 5.8
kardinata|Tomatoes|p|lb|3120|11237|8|13|8|57 76*3 80 106 110 133*14 84 76*7 54
hakurei|Turnips|p|lb|173|778|1|2|4|6.2 14*5 8.2 0*17 2.1 14*5 12
M|Marigold, live|m|trays|136|3536|1|30|3|2*6 6*14 4*10
P|Purple Basil|m|trays|116|3016|1|30|3|2*6 6*14 2*10
R|Red Vein Sorrel|m|trays|88|2288|1|30|3|2*6 4*14 2*10
spicy|Spicy Greens|m|trays|448|10752|1|60|3|10*6 22*14 8*10
T|Thai Basil|m|trays|116|3016|1|30|3|2*6 6*14 2*10
pinkbutton|Bachelor’s Button|f|stems|340|680|3|3|12|28 40*7 34
prairie|Black Eyed Susan|f|each|405|810|2|2|11|23 81*2 58 7.7 54*2 46
havana|Calla|f|stems|82|245|3|12|2|5.1*4 0 5.1*8 0 5.1*4
cosmos|Cosmos|f|stems|2040|1020|1|2|11|54 95*6 177 190*3 109 95*5 82
dahlia|Dahlia|f|stems|1120|1680|1|6|15|56 131*8 19
kisses|Daucus|f|each|475|950|1|1|14|45 158*2 113
charm|Gladiolus|f|stems|428|750|5|15|5|41 71 31 0*2 41 71 31 0 41 71 31
lily|Lily|f|each|468|1404|9|36|4|7.2 31 1.9 12 7.7 24 59 14*2 15 48 29 23 9.6 24 59 14*2 7.7 17 27 12 1.9
solo|Lisianthus|f|each|756|1512|4|5|9|153*3 0 99*3
marigoldf|Marigold|f|each|306|612|1|1|14|31 36*7 26
cannes|Snapdragon|f|stems|490|490|4|16|2|7.3 47 54 15 0 7.3 47 54 15 7.3 47 54 15 0*10 7.3 47 54 15
stoxrose|Stock|f|stems|216|324|3|9|0|5.1 36 31 0*2 5.1 36 31 0*14 5.1 36 31
strawflower|Strawflower|f|stems|288|576|1|1|10|4.8 34*8 14
sunny|Sunflower, branching|f|each|153|306|1|1|10|33 38*3 5.5
sunfill|Sunflower, single|f|stems|510|638|4|20|10|87 15 0*3 87 15 0*2 87 15 0*2 87 15 0*3 87 15
yarrowred|Yarrow|f|each|272|544|2|2|13|2.3 16 44 54*2 52 38 11
zinnia|Zinnia|f|stems|651|391|1|2|11|4.9 34*8 39 69 54 34*6 4.9`.split('\n').map(l=>{const[ph,n,g,u,t,w,v,pl,s,k]=l.split('|'),a=k.split(' ').flatMap(x=>{const[p,q]=x.split('*').map(Number);return Array(q||1).fill(p)});return{ph,n,g,u,t:+t,w:+w,v:+v,pl:+pl,price:+w/+t,k:[...Array(+s).fill(0),...a,...Array(38).fill(0)].slice(0,38)}});
// revenue by week, as the page shows it
const TOT=[8,54,69,683,949,1629,1879,2117,2252,3386,3752,4157,4135,4578,5288,5754,5428,4726,4630,4731,4448,4468,4382,3734,3529,3360,3396,3432,3276,1680,1406,1163,1105,598,516,461,441,312];
const WKS='Apr 12,Apr 19,Apr 26,May 3,May 10,May 17,May 24,May 31,Jun 7,Jun 14,Jun 21,Jun 28,Jul 5,Jul 12,Jul 19,Jul 26,Aug 2,Aug 9,Aug 16,Aug 23,Aug 30,Sep 6,Sep 13,Sep 20,Sep 27,Oct 4,Oct 11,Oct 18,Oct 25,Nov 1,Nov 8,Nov 15,Nov 22,Nov 29,Dec 6,Dec 13,Dec 20,Dec 27'.split(',');
