// Read only the restaurant's published food sheet. The preview never reads the private farm plan.
// New varieties can be applied in place. A changed account, season, crop list, removed
// variety or incompatible allocation needs a fresh sheet on page load.
export function refreshSheet(current:any,payload:any,requests:any[]){
  const candidate=payload?.sheet??payload
  if(candidate?.v!==1 || candidate.restaurant?.id!==current.restaurant.id ||
    !candidate.updated||!/^\d{4}-\d{2}-\d{2}$/.test(candidate.updated)||candidate.updated<current.updated ||
    JSON.stringify(candidate.mondays)!==JSON.stringify(current.mondays)||
    !Array.isArray(candidate.crops)||candidate.kinds?.length&&!candidate.kinds.includes('veg'))return
  const byId=new Map<string,any>()
  for(const r of candidate.crops){
    if(r.kind!=='veg')continue
    if(!r.id||byId.has(r.id))return
    byId.set(r.id,r)
  }
  const crops=[]
  for(const old of current.crops){
    if(old.kind!=='veg')continue
    const r=byId.get(old.id)
    if(!r||r.unit!==old.unit||!Array.isArray(r.weekly)||r.weekly.length!==current.mondays.length||
      !r.weekly.every((n:number)=>Number.isFinite(n)&&n>=0)||!(r.varieties==null||Array.isArray(r.varieties)))return
    const existing=new Map<string,any>((old.varieties||[]).map((v:any)=>[v.id,v]))
    const seen=new Set()
    const varieties=[]
    for(const v of r.varieties||[]){
      if(!v||typeof v.id!=='string'||!v.id||typeof v.name!=='string'||!v.name.trim()||seen.has(v.id))return
      seen.add(v.id)
      const prior=existing.get(v.id)
      const plan=v.plan??prior?.plan
      if(plan!=null&&(!Array.isArray(plan)||plan.length<2||!plan.every(Number.isFinite)||
          !Number.isInteger(plan[0])||!Number.isInteger(plan[1])||plan[0]<0||
          plan[1]<plan[0]||plan[1]>=r.weekly.length))return
      if(prior&&plan&&requests.some(q=>q.row===r.id&&q.variant===v.id&&q.state!=='withdrawn'&&
          q.weeks.some((i:number)=>i<plan[0]||i>plan[1])))return
      varieties.push({...prior,id:v.id,name:v.name.trim(),photo:typeof v.photo==='string'?v.photo:'',...(plan?{plan}:{} )})
    }
    for(const id of existing.keys())if(!seen.has(id))return
    const active=requests.filter(q=>q.row===r.id&&q.state!=='withdrawn')
    if(r.weekly.some((n:number,i:number)=>active.reduce((sum,q)=>sum+(q.weeks.includes(i)?q.amount:0),0)>n))return
    crops.push({...old,weekly:r.weekly,varieties})
  }
  if(crops.length!==byId.size)return
  const next={...current,crops,updated:candidate.updated}
  return JSON.stringify(next)===JSON.stringify(current)?undefined:next
}

// Pause while a chef is editing so an update cannot change a choice under their finger.
export function followSheet(idle:()=>boolean, receive:(sheet:any)=>void,
  url='harvest.json',status?:(value:'offline'|'gone'|'ok')=>void){
  let active=true
  let pending=false
  const read=async()=>{
    if(!active||pending||document.hidden||!navigator.onLine||(!status&&!idle()))return
    pending=true
    const ac=new AbortController()
    const deadline=setTimeout(()=>ac.abort(),9000)
    try{
      const res=await fetch(url,{cache:'no-store',mode:'same-origin',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:ac.signal})
      if(!active)return
      if(res.status===410||res.status===404){
        status?.('gone')
        return
      }
      if(!res.ok)throw Error()
      const sheet=await res.json()
      if(active&&idle()&&!document.hidden){
        receive(sheet)
        status?.('ok')
      }
    }catch{
      if(active)status?.('offline')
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
  if(!s||s.v!==1||s.sample||!date(s.updated)||!name(s.farm?.name)||!name(s.restaurant?.name)||!id(s.restaurant?.id))return
  if(!Array.isArray(s.mondays)||!s.mondays.length||s.mondays.length>54||new Date(s.mondays[0]).getUTCDay()!==1)return
  if(!s.mondays.every((m:string,i:number)=>date(m)&&Date.parse(m)===Date.parse(s.mondays[0])+604800000*i))return
  if(prior&&(prior.restaurant.id!==s.restaurant.id||JSON.stringify(s.mondays)!==JSON.stringify(prior.mondays)))return
  if(!Array.isArray(s.crops)||(s.trays&&!Array.isArray(s.trays.mixes)))return
  const all=[...s.crops,...(s.trays?.mixes||[])]
  if(!all.every(r=>r&&id(r.id)&&name(r.name)&&Number.isFinite(r.price)&&r.price>0&&
    Array.isArray(r.weekly)&&r.weekly.length===s.mondays.length&&r.weekly.every((n:number)=>Number.isFinite(n)&&n>=0))||!unique(all))return
  for(const r of s.crops){
    if(r.kind!=='veg'||!['lb','head','each','pint','oz','bunch'].includes(r.unit)||!(r.min>0)||!Number.isFinite(r.min))return
    if(!Array.isArray(r.varieties))return
    for(const v of r.varieties){
      if(!v||!id(v.id)||!name(v.name)||!Array.isArray(v.weeks)||!v.weeks.length||
         !v.weeks.every((i:number,j:number)=>Number.isInteger(i)&&r.weekly[i]>0&&(!j||i>v.weeks[j-1])))return
    }
    if(!unique(r.varieties))return
  }
  return s
}
