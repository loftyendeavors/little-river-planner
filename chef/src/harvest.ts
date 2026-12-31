// Fetch only the same-origin directory of approved photos. A slow or
// unavailable directory never substitutes data for a restaurant sheet.
async function loadCatalog(){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),2500)
  try{
    const res=await fetch('/photos/index.json',{cache:'no-store',mode:'same-origin',credentials:'omit',
      redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal})
    return res.ok?await res.json():null
  }catch{
    return null
  }finally{
    clearTimeout(timer)
  }
}
// Pause while a chef is editing so an update cannot change a choice under their finger.
export function followSheet(idle:()=>boolean, receive:(sheet:any,catalog:any)=>void,
  url:string,status:(value:'offline'|'gone'|'ok')=>void,revision=()=>0,credentials:RequestCredentials='omit'){
  let active=true
  let pending=false
  const read=async()=>{
    if(!active||pending||document.hidden||!navigator.onLine)return
    const started=revision()
    pending=true
    const ac=new AbortController()
    const deadline=setTimeout(()=>ac.abort(),9000)
    try{
      const photos=loadCatalog()
      const res=await fetch(url,{cache:'no-store',mode:'same-origin',credentials,redirect:'error',referrerPolicy:'no-referrer',signal:ac.signal})
      if(!active)return
      if(res.status===410||res.status===404){
        status('gone')
        return
      }
      if(!res.ok)throw Error()
      const [sheet,catalog]=await Promise.all([res.json(),photos])
      if(active&&started===revision()&&idle()&&!document.hidden){
        receive(sheet,catalog)
        status('ok')
      }
    }catch{
      if(active)status('offline')
      // Keep the last local sheet. Retry when online or the tab is visible again.
    }finally{
      clearTimeout(deadline)
      pending=false
    }
  }
  read()
  const clock=setInterval(read,30000)
  document.addEventListener('visibilitychange',read)
  window.addEventListener('online',read)
  return ()=>{
    active=false
    clearInterval(clock)
    document.removeEventListener('visibilitychange',read)
    window.removeEventListener('online',read)
  }
}
// Real restaurant links have fixed Monday indexes and explicit harvest weeks.
// The first and last crops may move. Do not rebase requests onto other dates.
export function readPublished(payload:any,prior?:any) {
  const s=payload?.sheet
  const date=(v:any)=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))
  const id=(v:any)=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,60}$/.test(v)
  const name=(v:any)=>typeof v==='string'&&!!v.trim()
  const unique=(rows:any[])=>new Set(rows.map(r=>r.id)).size===rows.length
  if(!s||s.v!==1||s.sample||payload.sample||!date(s.updated)||!name(s.farm?.name)||!name(s.restaurant?.name)||!id(s.restaurant?.id))return
  if(!Array.isArray(s.mondays)||!s.mondays.length||s.mondays.length>54||new Date(s.mondays[0]).getUTCDay()!==1)return
  if(!s.mondays.every((m:string,i:number)=>date(m)&&Date.parse(m)===Date.parse(s.mondays[0])+604800000*i))return
  if(prior&&(prior.restaurant.id!==s.restaurant.id||JSON.stringify(s.mondays)!==JSON.stringify(prior.mondays)))return
  if(!Array.isArray(s.crops)||(s.trays&&!Array.isArray(s.trays.mixes)))return
  if(s.planning){
    const {catalog,mode}=s.planning
    if(!['planned','library'].includes(mode)||s.crops.length||s.trays?.mixes?.length||!Array.isArray(catalog))return
    if(!catalog.every((c:any)=>c&&name(c.name)&&['veg','micro','flower'].includes(c.kind)&&
      Array.isArray(c.varieties)&&c.varieties.every(name)&&(mode==='library'||c.scheduled===true)))return
  }
  const all=[...s.crops,...(s.trays?.mixes||[])]
  if(!all.every(r=>r&&id(r.id)&&name(r.name)&&Number.isFinite(r.price)&&r.price>0&&
    Array.isArray(r.weekly)&&r.weekly.length===s.mondays.length&&r.weekly.every((n:number)=>Number.isFinite(n)&&n>=0))||!unique(all))return
  // A likely week has a harvest and no amount: the farm says it so many weeks ahead.
  for(const r of all){
    if(r.likely===undefined&&r.ahead===undefined)continue
    if(!Number.isInteger(r.ahead)||r.ahead<1||r.ahead>53||!Array.isArray(r.likely)||
      !r.likely.every((i:number,j:number)=>Number.isInteger(i)&&r.weekly[i]===0&&(!j||i>r.likely[j-1])))return
  }
  for(const r of s.crops){
    const open=(i:number)=>r.weekly[i]>0||!!r.likely?.includes(i)
    if((r.kind==='flower'?!['stem','bunch','each'].includes(r.unit):r.kind!=='veg'||!['lb','head','each','pint','oz','bunch'].includes(r.unit))||!(r.min>0)||!Number.isFinite(r.min))return
    if(!Array.isArray(r.varieties))return
    for(const v of r.varieties){
      if(!v||!id(v.id)||!name(v.name)||!Array.isArray(v.weeks)||!v.weeks.length||
         !v.weeks.every((i:number,j:number)=>Number.isInteger(i)&&open(i)&&(!j||i>v.weeks[j-1])))return
      if(v.weekly!==undefined){
        const listed=new Set(v.weeks)
        if(!Array.isArray(v.weekly)||v.weekly.length!==s.mondays.length||
           !v.weekly.every((q:number,i:number)=>Number.isFinite(q)&&q>=0&&q<=r.weekly[i]&&(!q||listed.has(i))))return
      }
      if(v.price!==undefined&&(!Number.isFinite(v.price)||v.price<=0))return
    }
    if(!unique(r.varieties))return
  }
  return s
}
