const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const root=(process.env.LRF_WORK||'/tmp/lrf-work')+'/app',types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/json','.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp'};
const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const py=fs.readFileSync(path.join(__dirname,'../../../../tests/mapback_check.py'),'utf8'),START=py.match(/START = """([\s\S]*?)"""/)[1],SETTLED=py.match(/SETTLED = "(.*)"/)[1],WORDS=py.match(/WORDS = """([\s\S]*?)"""/)[1].replace(/\\\\/g,'\\');
const looks=JSON.parse(process.argv[2]),dpr=+process.argv[3]||1,W=+process.argv[4]||1707,H=+process.argv[5]||960;
(async()=>{const b=await chromium.launch(),ctx=await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:dpr,serviceWorkers:'block',reducedMotion:'reduce'}),p=await ctx.newPage();p.on('pageerror',e=>console.log('ERR',e.message));
await p.addInitScript(`(${START})()`);const url=`http://127.0.0.1:${srv.address().port}/`;
const open=async()=>{await p.goto(url);await p.waitForFunction('window.LRFApp&&LRFApp.state.ready');await p.evaluate("LRFApp.setView('map')");await p.waitForFunction(SETTLED);await p.waitForFunction("document.querySelector('.np-map').dataset.land")};
await open();await p.evaluate("LRFApp.setPlace({lat:40,lon:-100,name:'Example'})");await p.evaluate("localStorage.setItem('lrf-next:behind-map',JSON.stringify({look:'terraces'}))");await open();await p.waitForTimeout(400);
await p.addScriptTag({path:path.join(__dirname,'art.js')});)}
for(const [file,fn,opt,strength,dim] of looks){
 const worst=await p.evaluate(async([fn,opt,strength,dim,W,H,dpr,WORDS])=>{
  const c=window.eval(fn)(W,H,dpr,opt),el=document.querySelector('.np-behind'),mk=()=>{const k=document.createElement('canvas');k.width=c.width;k.height=c.height;return k};
  // the ground: the picture's own colors, softened and darker; over it the picture, which steps back where words stand
  const a=mk(),g=a.getContext('2d');g.filter=`blur(${70*dpr}px) brightness(${dim}) saturate(1.05)`;g.drawImage(c,-80*dpr,-80*dpr,c.width+160*dpr,c.height+160*dpr);
  const d=mk(),q=d.getContext('2d');q.drawImage(c,0,0);const m=mk(),n=m.getContext('2d');n.filter=`blur(${9*dpr}px)`;n.fillStyle='rgba(0,0,0,.80)';
  for(const w of window.eval(WORDS)()){const[x,y,x2,y2]=w.at;n.fillRect((x-16)*dpr,(y-7)*dpr,(x2-x+32)*dpr,(y2-y+14)*dpr)}
  q.globalCompositeOperation='destination-out';q.drawImage(m,0,0);
  const box=document.createElement('div');box.append(a,d);d.style.opacity=strength;el.replaceChildren(box);
  // the least contrast of a white word against the ground under it (98 of 100 points)
  const t=mk(),z=t.getContext('2d',{willReadFrequently:true});z.drawImage(a,0,0);z.globalAlpha=strength;z.drawImage(d,0,0);const L=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};let worst=[99,''];
  for(const w of window.eval(WORDS)()){const[x,y,x2,y2]=w.at.map(v=>Math.round(v*dpr)),D=z.getImageData(x,y,Math.max(1,x2-x),Math.max(1,y2-y)).data,all=[],ink=w.ink.map(L),li=.2126*ink[0]+.7152*ink[1]+.0722*ink[2];for(let i=0;i<D.length;i+=4){const l=.2126*L(D[i])+.7152*L(D[i+1])+.0722*L(D[i+2]);all.push((Math.max(l,li)+.05)/(Math.min(l,li)+.05))}all.sort((a,b)=>a-b);const v=all[Math.floor(all.length/50)];if(v<worst[0])worst=[+v.toFixed(2),w.said]}
  return worst},[fn,opt,strength,dim,W,H,dpr,WORDS]);
 await p.waitForTimeout(60);await p.screenshot({path:`/tmp/map-${file}.png`});console.log(file,'least contrast',worst.join(' '))}
await b.close();srv.close()})()
