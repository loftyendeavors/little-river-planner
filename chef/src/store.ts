// Where a chef's setup choices (picks, step, status) are kept.
// Stage 1: this phone only, per restaurant. Stage 2: the link's own record on the sync service (#712),
// with this phone as the fallback when there is no signal. Choices are preferences, never demand.
// usual: per crop, the chef's usual week (null = the farm's estimate), favourite varieties, 'only these', and months (null = all season).
export type Usual={amount?:number|null,favs?:string[],only?:boolean,months?:string[]|null}
export type Setup={step:number,picks:Record<string,'yes'|'no'|'later'>,status:'picking'|'paused'|'done',usual?:Record<string,Usual>,hinted?:boolean,finished?:boolean}
const keyOf=snap=>'lrf-chef-setup:'+((window as any).CHEF_LINK||'')+':'+snap.restaurant.id+':'+(snap.mondays[0]||'')
const valid=(d:any):d is Setup=>!!d&&Number.isInteger(d.step)&&d.step>=0&&typeof d.picks==='object'&&['picking','paused','done'].includes(d.status)
export async function loadSetup(snap):Promise<{data:Setup|null,durable:boolean}>{
 try{
  const raw=localStorage.getItem(keyOf(snap))
  const data=raw?JSON.parse(raw):null
  return {data:valid(data)?data:null,durable:true}
 }catch{return {data:null,durable:false}}
}
export async function saveSetup(snap,data:Setup):Promise<boolean>{
 try{localStorage.setItem(keyOf(snap),JSON.stringify(data));return true}catch{return false}
}
