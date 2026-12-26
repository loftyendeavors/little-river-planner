// Front Field South 9: rows.cjs missed this lettuce because it has no variety name. The planner's own engine on core.json: 4 rows 12 in. apart, plants 10 in. apart, in a bed 42 in. wide
PLA.forEach(p=>{if(p.b=='b26'&&!p.at&&p.c=='Lettuce'){p.W=42;p.at=[3,15,27,39];p.ir=10;p.fr=null}});
