// serves a chef dist with a made kitchen: LIKELY='{"cucumbers":2,"bush_beans":3,"tomatoes":4}' node serve.cjs <chef/dist> 8811 <chef/fixture/wicked-oyster.json>
const http=require('http'),fs=require('fs'),path=require('path');
const dist=process.argv[2],port=+process.argv[3];
const raw=JSON.parse(fs.readFileSync(process.argv[4]));
const want=['kale','cabbage','onions','potatoes','bush_beans','cucumbers','peppers','seasoning_peppers','tomatoes','cherry_tomatoes','grape_tomatoes','raspberries'];
const crops=raw.crops.filter(c=>want.includes(c.id)).map(c=>({...c,varieties:c.varieties.map(v=>{const weeks=c.weekly.flatMap((n,i)=>n>0&&(!v.plan||i>=v.plan[0]&&i<=v.plan[1])?[i]:[]);return {id:v.id,name:v.name,photo:v.photo,weeks}}).filter(v=>v.weeks.length)}));
const sheet={v:1,updated:'2027-07-05',farm:{name:raw.farm.name},restaurant:raw.restaurant,mondays:raw.mondays,crops,kinds:['veg']};
if(process.env.LIKELY)sheet.likely=JSON.parse(process.env.LIKELY);
const T={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
http.createServer((q,r)=>{const u=q.url.split('?')[0];
 if(u.startsWith('/api/s/')){r.setHeader('content-type','application/json');return r.end(JSON.stringify({sheet,version:'v1',notes:[],batch:null,choices:null}))}
 if(u==='/photos/index.json'){r.setHeader('content-type','application/json');return r.end('{"photos":{}}')}
 let f=path.join(dist,u.startsWith('/r/')?'index.html':u);if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(dist,'index.html');
 r.setHeader('content-type',T[path.extname(f)]||'text/plain');r.end(fs.readFileSync(f))}).listen(port);
