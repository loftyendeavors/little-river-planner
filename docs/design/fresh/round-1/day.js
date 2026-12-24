// One real day, July 8, 2027. Jobs, beds, amounts due and forecast are his plan's; what is picked, late, dry and the houses' readings are examples (README).
const JOBS=[
 {id:'kale',late:1,verb:'Sow',what:'Kale',v:'Chameleon',where:'Nursery',n:'3',u:'trays',ph:'chameleon',stop:6},
 {id:'pull',late:1,verb:'Pull out',what:'Cucumbers',v:'',where:'House B',n:'80',u:'plants',ph:'deltastar',stop:1},
 {id:'let',verb:'Pick',what:'Lettuce',v:'Salanova',where:'Towers',n:'265',u:'heads',ph:'salanova',stop:2},
 {id:'cuke',verb:'Pick',what:'Cucumbers',v:'Deltastar',where:'Cuke Tunnel',n:'20',u:'lb',ph:'deltastar',stop:4},
 {id:'tom',verb:'Pick',what:'Tomatoes',v:'Sunorange',where:'Front Field South',n:'ripe',u:'ones',ph:'sunorange',stop:5},
 {id:'set',verb:'Set out',what:'Lettuce',v:'Salanova',where:'Tower Row 2',n:'294',u:'plants',ph:'salanova',stop:2},
 {id:'sow',verb:'Sow',what:'Lettuce',v:'Salanova',where:'Nursery',n:'4',u:'sheets',ph:'salanova',stop:6,short:135},
 {id:'thr',verb:'Treat',what:'Thrips',v:'on the tomatoes',where:'House A, bed 2',n:'1',u:'bed',ph:'hotstreak',stop:3}];
const STOPS=[0,'House B','Towers','House A','Cuke Tunnel','Front Field South','Nursery'];
// the week of July 5: forecast, due by last night, picked
const PICKS=[['Cucumbers',198,107,40,'lb','cuke','leaf'],['Peppers',29,7,4,'lb','mellow','plum'],['Tomatoes',127,51,54,'lb','contessa','clay'],['Carrots',52,22,22,'lb','goldstar','straw'],['Kale',42,18,18,'bunches','chameleon','leaf']];
const DRY=[78,68,58,54,52,49,72],DN=['M','T','W','T','F','S','S'];
const NAV=['Today','Plan','Nursery','Houses & fields','Harvest','Crops'],PNAV=['Today','Map','Houses','Harvest','More'];
