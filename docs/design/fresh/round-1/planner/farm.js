// The farm on Today and the Map: the Map part's own engine (planner/map, as it stands), with this planner's drawer, season band and left column round it.
let DK=null,VP=null;const VV=()=>DK?DK.V:VP;
const camTo=(V,to,now)=>{if(!now)return V.fly(to);V.mode='';Object.assign(V.cam,{z:Math.log(to.s),x:to.x,y:to.y});V.tgt={...to};V.put(1);V.refresh()};
const replan=()=>{if(!VV())return;MP.ST.plan();VV().refresh();DK&&DK.redraw()};
class Farm extends MP.Desk{
 lapH(){return`<div class="map"></div><div class="ovl"><div class="cen"><div class="plt act"></div></div><div class="tipp"></div></div><div class="tgs">${tags()}</div><div class="hold"></div><div hidden><div class="cur"></div><b class="dy"></b><button class="og"><small></small></button><div class="p3"></div><aside class="drw"><div class="din"></div></aside><i class="pl"></i></div>`}
 view(){const v=super.view();if(this.mode!='mv')v.k=1;return v}
 room(){return[this.V.mw-64,this.V.mh-60]}
 mark(D){if(this.V&&this.V.playing)needle(D)}
 day(n){this.sh&&this.redraw();if(this.mode=='og')this.V.lit=openLit(n);if(this.V&&this.V.playing){S.D=n;const t=performance.now();if(t-(this.pl||0)>110){this.pl=t;$('#colM')._h=null;$('#colM').innerHTML=colM()}}}
 playing(on){if(!on&&S.play){S.play=0;S.D=Math.round(this.V.D);show()}}
 open(g,o){super.open(g,o);S.gar=g;colUp();holdDraw()}
 closeSheet(){const had=this.sh;super.closeSheet();if(had){S.gar=null;colUp()}}
 press(p,g){if(S.pg!='m')return;if(S.play)this.V.stop();super.press(p,g)}
 drawer(h,k){open(k,sheetB(k.slice(3)),'Bed');this.dk=k}
 noDrawer(){if(!this.dk)return;this.dk=null;if(String(S.open).startsWith('bed'))shut()}
 crops(){}
 bed(id,m){if(S.hold)return press(id);if(this.mode||plantsAt(id,this.d)[0])return super.bed(id,m);if(!isOpen(id,this.d))return say('That bed is being turned over');const V=this.V;V.bed=id;V.refresh();this.redraw();this.drawer('','bed'+id);const s=this.sh;if(!s)return;const q=s.L.Q.get(id),over=s.e.offsetLeft+q[0]+q[2]+26-(V.mw-780);s.s.go({x:-Math.max(0,over),y:0,sx:1,sy:1,o:1},{d:.42})}
 toast(t,undo){say(t,undo)}
 og(){super.og();colUp()}
}
const colUp=()=>{if(S.pg=='m'&&!PHN)soft($('#colM'),colM())};
const canMove=id=>{const p=plantsAt(id,S.D)[0];return p&&BY[id].g<17&&!p.r&&MP.canTake(id,p).length};
const swapP=to=>{const id=S.mv,p=plantsAt(id,S.D)[0],c=MP.canTake(id,p).find(c=>c.b.id==to);if(!c)return;const o=c.o,sw=(a,b)=>{p.b=a;if(o)o.b=b;plansNew();replan();if(S.pg=='m')phoneMap(1)};S.mv=null;sw(to,id);const n=x=>x.v||x.c;say(o?`${n(p)} and ${n(o)} traded places`:`${n(p)} is in bed ${BY[to].n}`,()=>sw(id,to))};
const PG_=[1,2,9,3,7,8,10,0,11,13,12,4,14,15,5,17,6,16];
const farmReady=async()=>{const bl={};for(const k in PH){const s=atob(PH[k].split(',')[1]),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);bl[k]=new Blob([a],{type:'image/webp'})}
 const src=[...document.styleSheets[0].cssRules].find(r=>r.cssText.startsWith('@font-face')&&/IS/.test(r.style.getPropertyValue('font-family'))).style.getPropertyValue('src');await MP.ST.open(bl,src);await Promise.all(Object.entries(bl).map(async([k,b])=>MP.PHB[k]=await createImageBitmap(b)));
 if(PHN){VP=new MP.View($('.fw'),{phone:1,id:'p',D:188,key:'sage',sel:S.gar,on:{press:(p,g)=>{if(S.hold||S.mv){const b=VP.near(g,GB[S.gar]||[],boxOf,8);if(b)return S.hold?press(b.id):swapP(b.id)}const G=VP.near(g,MP.GO,sheetOf,60);if(G!=null&&G!=19){S.gar=G;S.near=1;S.mv=null;phoneMap()}}}});VP.sel=S.gar;VP.refresh()}
 else{DK=new Farm($('.farm'),0);MP.use(DK)}
 for(let i=0;i<250&&!MP.ST.idle();i++)await new Promise(r=>setTimeout(r,40))};
