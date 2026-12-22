import { firstDelivery, hasOrdered, openOrders, orderMenu } from './ordering'
import {resolveKitchen} from './return'
import originals from './originals.json'
import { followSheet, readPublished } from './harvest'
import { load, save } from './store'
import { chefName, chefNames, cropName, forChef, nameVarieties } from './names'
import { blankWish, listNotes, listWaiting, listWords, readList, wished, wishText } from './wish'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createPortal } from 'react-dom'
import { Minus, Pointer, Link2, Flower2, CalendarRange, ChartNoAxesGantt, Sun, ZoomIn, CircleHelp, CalendarDays, Check, CircleAlert, Leaf, Sprout, Search, SlidersHorizontal, ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Copy, Heart, ShoppingBasket, MessageCircle, MessageSquareText, Repeat2, Pencil, Plus, X } from 'lucide-react'
import type { Answer, Req as StoredRequest, Saved as StoredData } from './store'
type Req = StoredRequest & {missingDate?:string,variant?:string,more?:More,section?:Row['kind'],product?:string,unit?:string}
type Saved = Omit<StoredData,'requests'> & {requests:Req[],retaking?:boolean,receipt?:Receipt,conflict?:Receipt,changes?:string[],calendar?:{kind:Row['kind'],mode:ViewMode,month:string,scope?:Scope,focus?:number}}

// ---------- the snapshot, made into rows ----------
type Variety = { id: string, name: string, photo: string, price?: number, plan?: number[], weeks?:number[] }
type Row = { id: string, name: string, unit: string, price: number, kind: 'veg' | 'micro' | 'flower', photo: string, min: number, weekly: number[], varieties: Variety[], countWord?: [string, string] }
type Card = { key: string, section: Row['kind'], row: Row }

let SNAP: any
let ROWS: Row[] = []
let MIXES: Row[] = []
let HAVE = new Set<string>()
const ICON = {veg:Leaf, micro:Sprout, flower:Flower2}
const SECTION = { veg: 'Crops', micro: 'Microgreens', flower:'Flowers' }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// An unnamed request uses the same crop share as its named varieties.
const variantOf=(q:Req)=>q.variant||''
const MIX='@mix'
function grows(v:Variety,i:number){
  if(v.weeks)return v.weeks.includes(i)
  return !v.plan||(i>=v.plan[0]&&i<=v.plan[1])
}
// A mix expresses the chef's preference for a blend from one crop.
// No extra supply is created. Exact weeks can include gaps between plantings.
function mixFor(r:Row):Variety|undefined {
  if(r.varieties.length<2)return
  const weeks=harvest(r).flatMap((n,i)=>n&&r.varieties.filter(v=>grows(v,i)).length>=2?[i]:[])
  if(weeks.length)return {id:MIX,name:r.name+' mix',photo:r.photo,weeks}
}
function choicesFor(r:Row){
  const mix=mixFor(r)
  return mix?[mix,...r.varieties]:r.varieties
}
const variantFor=(r:Row,id?:string)=>id===MIX?mixFor(r):r.varieties.find(v=>v.id===id)
const harvestYear=()=>SNAP.mondays[Math.floor(SNAP.mondays.length/2)].slice(0,4)


// Stable kitchen order. Only crops are grouped here. Variety names always come from the sheet.
const kitchen = [
  ['Leafy greens', ['arugula','salad_mix_baby','bok_choy','cabbage','kale','lettuce','little_gem_lettuce','salanova_lettuce','spinach','swiss_chard']],
  ['Herbs', ['basil','cilantro','dill','parsley']],
  ['Broccoli & stalks', ['broccoli','brussels_sprouts','cauliflower','celery']],
  ['Roots & bulbs', ['beets','carrots','rainbow_carrots_bunched','fennel','garlic','kohlrabi','leek','onions','potatoes','radishes','scallion','turnips','hakurei_turnip']],
  ['Summer vegetables', ['asian_eggplant','eggplant','bush_beans','pole_bean','cucumbers','mini_cucumber','pickling_cucumber','peppers','seasoning_peppers','snap_peas','summer_squash','sweet_corn','tomatillo','winter_squash']],
  ['Tomatoes', ['tomatoes','field_tomatoes','cherry_tomatoes','grape_tomatoes']],
  ['Berries', ['blackberries','raspberries','strawberry_day_neutral']]
] as const
const kitchenOrder = new Map<string,{label:string,order:number}>(kitchen.flatMap(([label,ids],i)=>ids.map((id,j)=>[id,{label,order:i*100+j}] as const)))
const groupOf = (r:Row)=>r.kind==='micro'?'Microgreens':r.kind==='flower'?'Flowers':kitchenOrder.get(r.id)?.label || kitchenOrder.get((r as any).category||r.photo)?.label || 'Other crops'
const orderOf = (r:Row)=>kitchenOrder.get(r.id)?.order ?? kitchenOrder.get((r as any).category||r.photo)?.order ?? 10000
function GroupName({rows,index}:{rows:Row[],index:number}){
  const r=rows[index]
  if(r.kind==='micro'||(index>0&&groupOf(rows[index-1])===groupOf(r)))return null
  return <h2 className="kitchenGroup">{groupOf(r)}</h2>
}

function init(raw: any) {
  SNAP = raw
  const allows=(kind:string)=>!raw.kinds?.length||raw.kinds.includes(kind)
  ROWS = (raw.crops || []).filter((r:any)=>allows(r.kind)).map((c: any) => ({ ...c, min: c.min || 0, varieties: c.varieties || [] }))
    .sort((a: Row, b: Row) => orderOf(a)-orderOf(b) || a.name.localeCompare(b.name))
  MIXES = (allows('micro') && raw.trays?.mixes || []).map((m: any) => ({ id: m.id, name: m.name, unit: 'tray', price: m.price, kind: 'micro', photo: m.photo, min: 1, weekly: m.weekly, varieties: [] }))
}
function Preference({data,r}:{data:Saved,r:Row}){
  if(data.picks[r.id]==='maybe')return <span className="maybeMark">Maybe</span>
  if(data.picks[r.id]==='no')return <span className="maybeMark">Passed</span>
  return null
}
// What the farm is told of the interview: the answers and hearts for what is on the sheet now. Preferences, never amounts.
type Chosen = {row:string,answer:string,varieties:{id:string}[]}
function choicesOf(data:Saved){
  const picks:Record<string,string>={}
  const hearts:Record<string,string[]>={}
  for(const r of [...ROWS,...MIXES]){
    const answer=data.picks[r.id]
    if(answer)picks[r.id]=answer==='later'?'maybe':answer
    const liked=r.varieties.filter(v=>data.hearts[r.id]?.includes(v.id)).map(v=>v.id)
    if(liked.length)hearts[r.id]=liked
  }
  return {picks,hearts}
}
// Everything this browser holds, on the sheet or not: a change of sheet is not a change of answer.
function answersIn(data:Saved){
  const row=([,v]:[string,any])=>Array.isArray(v)?v.length>0:!!v
  const sort=(o:any)=>Object.entries(o||{}).filter(row).map(([k,v])=>[k,Array.isArray(v)?[...v].sort():v]).sort((a:any,b:any)=>a[0]<b[0]?-1:1)
  return JSON.stringify([sort(data.picks),sort(data.hearts)])
}
const NOTHING='[[],[]]'
// Only an answer changed in this browser is sent, never a page merely opened.
function choicesDue(data:Saved|undefined,told:string){
  if(data?.status!=='done'||data.retaking||answersIn(data)===told)return false
  const {picks,hearts}=choicesOf(data)
  // Everything unpicked is news only to a farm that holds something.
  return !!told&&told!==NOTHING||Object.keys(picks).length+Object.keys(hearts).length>0
}
// A finished interview from before the farm kept answers is sent once if the farm has none. If it has some, they are newer.
const alreadyTold=(data:Saved,saved?:Chosen[]|null)=>data.status==='done'&&!!saved?.length?answersIn(data):''
// A new browser starts from the answers the kitchen already gave. A browser with its own answers keeps them.
function withChoices(data:Saved,saved?:Chosen[]|null):Saved{
  if(!saved?.length||data.status!=='new'||Object.keys(data.picks).length)return data
  return {...data,status:'done',step:0,
    picks:Object.fromEntries(saved.filter(x=>x.answer).map(x=>[x.row,x.answer as Answer])),
    hearts:Object.fromEntries(saved.filter(x=>x.varieties.length).map(x=>[x.row,x.varieties.map(v=>v.id)]))}
}
const answered = (cards:Card[],data:Saved) => cards.every(c=>['yes','no','maybe','later'].includes(data.picks[c.key]))
const offered = (): Row['kind'][] => (['veg', 'micro','flower'] as const).filter(k => k === 'micro' ? MIXES.length > 0 : ROWS.some(r => r.kind === k))
const rowsOf = (kind: string) => kind === 'micro' ? MIXES : ROWS.filter(r => r.kind === kind)
const rowById = (id: string) => ROWS.find(r => r.id === id) || MIXES.find(r => r.id === id)
const pickKey = (r: Row) => r.id
const foodName = (r:Row) => r.kind==='micro'?r.name+' microgreens':r.name
const harvest = (r:Row) => r.weekly.map(n=>n>=(r.min||step(r,0)) ? n : 0)
// Keep old, out-of-catalog records dormant so they cannot appear in Review,
// use a share, or be reactivated by a batch restore. Do not discard them.
export function chefState(source:Saved){
  const requests=Array.isArray(source.requests)?source.requests:[]
  const stocked=(q:Req)=>q.row ? !!rowById(q.row) :
    q.more ? !!rowById(q.more.row) : !q.section||offered().includes(q.section)
  const current=requests.filter(stocked)
  const live=new Set(current.map(q=>q.id))
  const batches=(Array.isArray(source.batches)?source.batches:[]).map(b=>({...b,ids:b.ids.filter(id=>live.has(id))})).filter(b=>b.ids.length)
  const inactive=requests.filter(q=>!stocked(q))
  const previous=(source as any).inactive
  return {...source,picks:source.picks||{},hearts:source.hearts||{},
    step:Number.isInteger(source.step)&&source.step>=0?source.step:0,
    requests:current,batches,
    ...(inactive.length?{inactive:{requests:[...(previous?.requests||[]),...inactive],batches:source.batches}}:{})}
}

// ---------- words and figures ----------
const md = (i: number) => {
  const date = SNAP.mondays[i]
  if(!date) return 'Earlier date'
  const [, m, d] = date.split('-')
  return MON[+m - 1] + ' ' + +d
}
function span(a: number, b: number) {
  if (a === b) return md(a)
  const same = SNAP.mondays[a].slice(5, 7) === SNAP.mondays[b].slice(5, 7)
  return md(a) + ' – ' + (same ? String(+SNAP.mondays[b].slice(8)) : md(b))
}
function weeksText(weeks: number[]) {
  const w = [...weeks].sort((a, b) => a - b)
  const joined = w.every((x, k) => k === 0 || x === w[k - 1] + 1)
  if (joined) return span(w[0], w[w.length - 1])
  const groups:number[][]=[]
  for(const i of w){
    const last=groups[groups.length-1]
    if(last && last[1]===i-1) last[1]=i
    else groups.push([i,i])
  }
  return groups.map(([a,b])=>span(a,b)).join(', ')
}
const fig = (n: number) => String(Math.round(n * 10) / 10)
const money = (n: number) => '$' + n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const UNIT: Record<string, [string, string]> = { lb: ['lb', 'lb'], head: ['head', 'heads'], bunch: ['bunch', 'bunches'], stem: ['stem', 'stems'], each: ['each', 'each'], pint: ['pint', 'pints'], oz: ['oz', 'oz'], tray: ['tray', 'trays'] }
const COUNTS:Record<string,[string,string]>={bok_choy:['head','heads'],fennel:['bulb','bulbs']}
const unitOf = (r: Row, n: number) => (r.countWord || (r.unit==='each'&&(COUNTS[r.id]||COUNTS[(r as any).category||r.photo])) || UNIT[r.unit] || [r.unit, r.unit])[n === 1 ? 0 : 1]
const priceOf = (r: Row) => unitOf(r,1) === 'each' ? money(r.price) + ' each' : money(r.price) + '/' + unitOf(r,1)
const peak = (r: Row) => Math.max(...r.weekly)
function runs(w: number[]) {
  const out: [number, number][] = []
  w.forEach((x, i) => {
    if (!x) return
    const last = out[out.length - 1]
    if (last && i - last[1] === 1) last[1] = i
    else out.push([i, i])
  })
  return out
}
const step = (r: Row, n: number) => r.unit === 'lb' && n < 10 ? 0.5 : 1
const floorTo = (r: Row, n: number) => { const s = step(r, n); return Math.floor(n / s + 1e-9) * s }

// Crop requests and named varieties consume the same weekly share.
const titleFor=(r:Row,q:Req)=>{
  const variant=variantFor(r,q.variant)
  return variant?.id===MIX?variant.name:variant ? variant.name+' · '+r.name : foodName(r)
}
// Move only affected dates out of the estimate. Never silently substitute a
// date, a different variety, or a smaller quantity for the kitchen's request.
export function reconcile(source:Saved):Saved {
  const requests:Req[]=[]
  const changes=[...(source.changes||[])]
  for(const q of source.requests){
    if(q.missingDate){
      changes.push(q.missingDate)
      continue
    }
    if(q.more&&q.state==='draft'){
      const m=q.more
      const r=rowById(m.row)
      const v=r&&m.variant?variantFor(r,m.variant):undefined
      const available=m.weeks.filter(i=>r&&(!q.unit||q.unit===r.unit)&&harvest(r)[i]&&(!m.variant||v&&grows(v,i)))
      if(available.length!==m.weeks.length)changes.push(q.text||'Extra request · '+m.row)
      if(available.length)requests.push({...q,more:{...m,weeks:available}})
      continue
    }
    if(!q.row||q.state==='withdrawn'){
      requests.push(q)
      continue
    }
    const r=rowById(q.row)
    const kept:number[]=[]
    for(const i of q.weeks){
      if(r&&(!q.unit||r.unit===q.unit)&&fits({...q,weeks:[i]},requests)){
        kept.push(i)
        continue
      }
      const product=q.product||(r?titleFor(r,q):q.variant||q.row)
      const unit=q.unit||r?.unit||''
      changes.push(product+' · '+md(i)+' · '+(q.amount?fig(q.amount)+' '+unit:'Skip'))
    }
    if(kept.length)requests.push({...q,weeks:kept})
  }
  return {...source,requests,changes}
}

function shown(r:Row,i:number,reqs:Req[]){
  const list=reqs.filter(q=>q.row===r.id&&q.state!=='withdrawn'&&q.weeks.includes(i))
  if(!list.length)return null
  const amount=list.reduce((n,q)=>n+q.amount,0)
  return {amount,skip:amount===0}
}
function remainingFor(r:Row,reqs:Req[],except?:string){
  const available=[...r.weekly]
  for(const q of reqs){
    if(q.row!==r.id || q.state==='withdrawn' || (except && q.id===except))continue
    for(const i of q.weeks)available[i]-=q.amount
  }
  return available.map(n=>floorTo(r,Math.max(0,n)))
}
function fits(input:any,requests:Req[]){
  const r=rowById(input.row)
  if(!r || !input.weeks.length || !Number.isFinite(input.amount) || input.amount<0)return false
  if(input.amount!==0 && (input.amount<(r.min||step(r,0)) || floorTo(r,input.amount)!==input.amount))return false
  const chosen=input.variant?variantFor(r,input.variant):null
  if(input.variant&&!chosen)return false
  const available=remainingFor(r,requests,input.editing)
  return input.weeks.every((i:number)=>Number.isInteger(i)&&r.weekly[i]>0&&(!chosen||grows(chosen,i))&&available[i]>=input.amount&&
    (input.amount>0 || !shown(r,i,requests)?.amount))
}

// ---------- photos (catalog and bundled originals) ----------
// Source margins measured once from the approved files, in 1280px coordinates.
const margins: Record<string, [number,number]> = {"v_always_sunny_gold":[217,207],"v_red_long_of_tropea":[200,230],"v_prospera_renee":[197,197],"v_prairie_sun":[195,239],"v_viviana_pink":[209,209],"v_stox_deep_rose":[26,161],"v_cannes_mix_ii_iii":[199,256],"v_hakurei":[195,195],"v_coco_mix":[163,163],"v_sunpeach":[226,274],"v_evening_star":[0,59],"v_joan_j":[139,158],"v_kardinata":[182,182],"v_mellow_star":[334,249],"v_amalfi":[0,47],"daucus":[186,211],"v_birthday_party_mix":[209,209],"v_gold_star":[32,0],"v_blushella":[196,158],"v_double_frappe_apricot_2":[70,166],"v_contessa":[148,148],"v_purple_kisses":[180,180],"v_glow_stix_sunrise_mix":[118,118],"v_sweet_ark_ponca":[94,0],"v_vincent_s_fresh":[18,0],"v_prime_ark_freedom":[136,136],"v_stox_silver":[182,182],"v_samurai_252":[56,0],"v_stox_rose_pink":[230,172],"v_white_button":[144,144],"v_deco_jaune":[0,36],"v_noblessa":[156,198],"v_honeysnax":[206,180],"v_rose":[202,202],"v_mocha":[46,0],"v_solo_white":[144,210],"v_attracta":[188,188],"arugula":[215,215],"cauliflower":[153,120],"celery":[6,0],"swiss_chard":[256,232],"tomatillo":[153,193],"mini_napa":[80,80],"m_arugula":[215,215],"m_cilantro":[300,292],"m_pea_shoots":[215,215],"m_sunflower_shoots":[240,240],"m_wheatgrass":[283,283],"v_nemesis":[215,215],"v_esmee":[260,340],"v_little_shanghai":[152,176],"v_samantha":[160,160],"v_mamba":[263,262],"v_cecelia":[0,7],"v_codex_salanova_hydroponic_red_sweet_crisp":[215,215],"v_cook_salanova_hydroponic_green_oakleaf":[169,0],"v_felicie":[0,10],"v_kobuka_salanova_green_gem":[210,215],"v_sunagri":[186,208],"v_xem_salanova_hydroponic_red_oakleaf":[64,366],"v_teton":[208,192],"v_golden_hour":[64,0],"v_pea_field":[215,215]}
function usable(id: string) {
  const [left, right] = margins[id] || [0, 0]
  return 1280 - left - right
}
function Pic({ id, alt = '', card = false, eager = false }: { id?: string, alt?: string, card?: boolean, eager?: boolean }) {
  const [broken, setBroken] = useState('')
  if (!id || !HAVE.has(id) || broken === id) {
    return <span className="pic none" aria-hidden="true"><Leaf strokeWidth={1.5} size={20}/></span>
  }
  const [l,r] = margins[id] || [0,0]
  const src = shot(id, card ? 1280 : 640)
  const [w,h] = nativePhoto[id] || [1280,850]
  const inner = w-l-r
  const marked=['v_chameleon','v_mini_napa_2','v_nabai'].includes(id)
  const style = {
    '--ratio':String(inner / h),
    '--imgwidth': (w*100 / inner) + '%',
    '--offset': (-100 * l / inner) + '%'
  } as React.CSSProperties
  return <span className={marked?"crop marked":"crop"} style={style}><span className="cropFrame">
    <img key={id} className="pic" alt={alt} width={w} height={h}
      src={src} fetchPriority={card ? 'high' : 'auto'} decoding="async" loading={card || eager ? 'eager' : 'lazy'}
      data-bands={l / 1280 + ' ' + r / 1280}
      onError={() => setBroken(id)} onLoad={e=>e.currentTarget.classList.add('ready')}/>
  </span></span>
}
function PhotoArea({photo,name}: {photo: string, name: string}) {
  const [density,setDensity]=useState(window.devicePixelRatio || 1)
  useEffect(()=>{
    const size=()=>setDensity(window.devicePixelRatio || 1)
    window.addEventListener('resize',size)
    return ()=>window.removeEventListener('resize',size)
  },[])
  const [w,h]=nativePhoto[photo] || [usable(photo),850]
  const caps = {'--nativeW': (w / density) + 'px','--nativeH': (h / density) + 'px'} as React.CSSProperties
  return <div className={["v_nabai","v_chameleon"].includes(photo)?"heroBox square":"heroBox"} style={caps}><div className="hero"><Pic id={photo} alt={name} card/></div></div>
}
const Mark = () => <i className="mark" aria-hidden="true"/>

function Brand() {
  const [open,show]=useState(false)
  const content=<><Mark/><b>{SNAP.farm.name}</b><span className="who">{SNAP.restaurant.name}</span></>
  const link=shelf.address
  if(!link)return <div className="brand">{content}</div>
  return <>
    <button className="brand kitchenAddress" title="Short link" aria-label={SNAP.restaurant.name+' · Short link'}
      onClick={()=>show(true)}>{content}<Link2 size={16}/></button>
    {open&&createPortal(<ReturnSheet link={link} close={()=>show(false)}/>,document.body)}
  </>
}

function ReturnSheet({link,close}:any){
  const [saved,set]=useState<boolean>()
  const [busy,wait]=useState(false)
  const [message,tell]=useState('')
  useEffect(()=>{
    shelf.addressOpen=true
    link.saved().then(set).catch(()=>tell('Could not check this browser. Try again later.'))
    return ()=>{shelf.addressOpen=false}
  },[])
  async function act(){
    wait(true)
    try{
      if(saved)return await link.forget()
      if(await link.remember()){
        set(true)
        tell('Ready. Bookmark this address or type it next time.')
      }else tell('This browser already uses that address for another invitation. Keep your private link or forget the other shortcut first.')
    }catch{
      tell('Could not change this shortcut. Keep your original invitation.')
    }finally{
      wait(false)
    }
  }
  return <Sheet title="Short link" close={close} compact>
    <div className="shortLink">
      <div className="shortAddress"><strong>{link.path}</strong><b>{location.host}</b></div>
      <p>{saved?'This browser can open the short link. Keep the private invitation for other devices.':
        'Remember this kitchen for 30 days? Anyone using this browser could view the harvest and send requests.'}</p>
      {message&&<p role="status">{message}</p>}
      <button className={'btn wide'+(saved?'':' main')} onClick={act} disabled={busy||saved===undefined}>
        {busy?'Working…':saved?'Forget and close this calendar':'Remember on this browser'}
      </button>
    </div>
  </Sheet>
}

// One line said once, while it holds: no signal, or a phone that cannot keep choices.
function Notice({ durable }: { durable: boolean }) {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    addEventListener('online', on)
    addEventListener('offline', off)
    return () => { removeEventListener('online', on); removeEventListener('offline', off) }
  }, [])
  if (!durable) return <p className="notice" role="status">Your choices are kept for this visit only: this browser is not keeping them.</p>
  if (!online) return <p className="notice" role="status">You’re offline. Your choices are kept on this phone.</p>
  return null
}

// ---------- the interview ----------
function cardsOf(): Card[] {
  return [...ROWS,...MIXES].map(row=>({key:row.id,section:row.kind,row}))
}

function Tiles({ items, hearts, onHeart, label }: { items: Variety[], hearts: string[], onHeart: (id: string) => void, label: string }) {
  const row = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(0)
  const [over, setOver] = useState(false)
  const pages = Math.ceil(items.length / 4)
  useEffect(() => {
    const el = row.current
    if (!el) return
    const measure = () => setOver(el.scrollWidth > el.clientWidth + 1)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [items.length])
  const pageWidth = () => {
    const el = row.current!
    const tile = el.firstElementChild as HTMLElement
    return tile ? 4 * (tile.offsetWidth + 8) : el.clientWidth
  }
  const go = (d: number) => row.current!.scrollBy({ left: d * pageWidth(), behavior: reduced() ? 'auto' : 'smooth' })
  const onScroll = () => {
    const el = row.current!
    const last = el.scrollWidth - el.clientWidth - el.scrollLeft <= 2
    setPage(last ? pages - 1 : Math.round(el.scrollLeft / pageWidth()))
  }
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      go(e.key === 'ArrowRight' ? 1 : -1)
    }
  }
  return <div className="varieties">
    <div className="varHead">
      <span><b>{label}</b><span className="anyLike"> · Tap your favorites</span></span>
      {over && <span className="pager">
        <button className="key" aria-label="Previous varieties" disabled={page <= 0} onClick={() => go(-1)}><ChevronLeft size={18}/></button>
        <button className="key" aria-label="Next varieties" disabled={page >= pages - 1} onClick={() => go(1)}><ChevronRight size={18}/></button>
      </span>}
    </div>
    <div className="tiles" ref={row} onScroll={onScroll} onKeyDown={keys} role="group" aria-label={label + '. Arrow keys page through them.'}>
      {items.map(v => {
        const on = hearts.includes(v.id)
        return <button key={v.id} className="tile" aria-pressed={on} aria-label={v.name + (v.price ? ', ' + money(v.price) + ' a tray' : '') + (on ? ', hearted' : ', heart it')} onClick={() => onHeart(v.id)}>
          <span className="tilePic"><Pic id={v.photo} eager/><i className="heart"><Heart size={13} fill={on ? 'currentColor' : 'none'}/></i></span>
          <span className="tileName">{v.name}</span>
          {v.price != null && <span className="tilePrice">{money(v.price)}</span>}
        </button>
      })}
    </div>
    {over && pages > 1 && <div className="dots" aria-hidden="true">{Array.from({ length: pages }, (_, k) => <i key={k} className={k === page ? 'on' : ''}/>)}</div>}
  </div>
}

// Both scales allocate an equal column to each month and a slot for each harvest Monday.
// A change in volume does not interrupt a continuous harvest.
function harvestPositions(months:Month[]){
  const positions:number[]=[]
  months.forEach(({weeks},m)=>weeks.forEach((w,j)=>{positions[w]=100*(m+j/weeks.length)/months.length}))
  if(months.length)positions[months[months.length-1].weeks.slice(-1)[0]+1]=100
  return positions
}
function HarvestScale({weekly,compact=false}:{weekly:number[],compact?:boolean}){
  const months=useMemo(()=>guideMonths(monthsOf(),[...ROWS,...MIXES]),[])
  const pct=useMemo(()=>harvestPositions(months),[months])
  const ranges=runs(weekly)
  const high=Math.max(...weekly)
  const peaks=runs(weekly.map(n=>n>0&&n===high?1:0))
  return <span className={'harvestScale'+(compact?' compact':'')} aria-hidden="true">
    <span className="seasonLine">{ranges.map(([a,b])=>
      <i className="greenRun" key={a} style={{left:pct[a]+'%',right:Math.max(0,100-pct[b+1])+'%'}}/>
    )}{peaks.map(([a,b])=><i className="peakRun" key={a} style={{left:pct[a]+'%',right:Math.max(0,100-pct[b+1])+'%'}}/>)}</span>
    <span className="monthChart">
      {months.map(({m,y,weeks},i)=><span key={y+'-'+m} className={weeks.some(w=>weekly[w]>0)?'monthSlot growing':'monthSlot'}>
        <span>{compact&&i%2!==0?'':months.length>10?MON[m][0]:MON[m]}</span>
      </span>)}
    </span>
  </span>
}
function Availability({weekly}:{weekly:number[]}) {
  const periods=runs(weekly)
  if(!periods.length) return <p className="harvestBand">No harvest weeks planned</p>
  return <div className="harvestBand">
    <div className="harvestDates">
      {periods.map(([a,b],k)=><div className="period" key={a}>
        <div className="periodLabel">{!k&&<CalendarDays size={15} aria-hidden="true"/>}{k?'Returns':'Available'}</div>
        <div className="periodDates">{span(a,b)}</div>
      </div>)}
    </div>
    <HarvestScale weekly={weekly}/>
  </div>
}

// Resume in the same sequence even if the last few items are the only ones unanswered.
function firstUnanswered(saved:Saved){
  return cardsOf().findIndex(c=>!['yes','no','maybe','later'].includes(saved.picks[c.key]))
}

function retake(data:Saved):Saved{
  return {...data,step:0,retaking:true,status:'picking'}
}
// Where a chef lands after the interview: the whole season at a glance, with the crops they would use.
// Someone who skipped ahead sees every crop.
function landing(d:Saved):Saved{
  const mine=answered(cardsOf(),d)&&cardsOf().some(({row})=>selectedFor(row,{...d,requests:[]},'My picks'))
  return {...d,calendar:{kind:offered()[0],...d.calendar,month:'',mode:'Season',scope:mine?'My picks':'All',focus:-1}}
}
// The months a crop is picked, in words anyone reads the same way: Jun–Jul, Sep–Nov.
function seasonWords(weekly:number[],months:Month[]){
  const out:string[]=[]
  for(let i=0;i<months.length;i++){
    if(!months[i].weeks.some(w=>weekly[w]))continue
    let j=i
    while(months[j+1]?.weeks.some(w=>weekly[w]))j++
    out.push(MON[months[i].m]+(j>i?'–'+MON[months[j].m]:''));i=j
  }
  return out.join(', ')
}
// Every crop on one page of pictures. A tap is a yes; what is not tapped is simply not picked, never a no.
const isPicked=(d:Saved,id:string)=>['yes','maybe','later'].includes(d.picks[id])
// One tap picks a crop, another leaves it out with its favorites, so the farm is never told of a heart on a crop nobody picked.
function tapPick(d:Saved,id:string):Saved{
  const picks={...d.picks},hearts={...d.hearts}
  if(isPicked(d,id)){delete picks[id];delete hearts[id]}else picks[id]='yes'
  return {...d,picks,hearts}
}
// The kinds of one crop, opened in the grid under its own row. The tapped tile stays where it is on the screen, and
// the pictures start small at the tile's circles and land in place.
function KindDrawer({row,liked,shut,pick,close}:{row:Row,liked:string[],shut:boolean,pick:(id:string)=>void,close:()=>void}){
  const box=useRef<HTMLDivElement>(null)
  React.useLayoutEffect(()=>{
    const el=box.current,tile=el?.previousElementSibling?.getBoundingClientRect(),me=el?.getBoundingClientRect()
    if(!el||!tile||!me)return
    el.style.setProperty('--from',Math.round(tile.left-me.left+34)+'px')
    el.style.setProperty('--notch',Math.round(tile.left-me.left+tile.width/2)+'px')
    el.querySelectorAll<HTMLElement>('.kindTile').forEach(k=>{
      k.style.setProperty('--dx',Math.round(tile.left-me.left+34-(k.offsetLeft+k.offsetWidth/2))+'px')
    })
  },[row.id])
  useEffect(()=>{
    // Once it is open, bring the end of it above the bar, never at the cost of the tapped tile.
    const t=setTimeout(()=>{
      const el=box.current,tile=el?.previousElementSibling
      if(!el||!tile)return
      const low=(document.querySelector('.unsentBar')?.getBoundingClientRect().top??innerHeight)-12
      const over=Math.min(el.getBoundingClientRect().bottom-low,tile.getBoundingClientRect().top-72)
      if(over>4)scrollBy({top:over,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})
    },340)
    return ()=>clearTimeout(t)
  },[row.id])
  return <div ref={box} className={'kindDrawer'+(shut?' shut':'')} role="group" aria-label={'Kinds of '+foodName(row)}><div className="drawerFold"><div className="drawerBody">
    <p><b>Any favorites?</b><button onClick={close} aria-label="Close"><X size={20}/></button></p>
    <div className="wishKinds">{row.varieties.map((v,i)=>{const on=liked.includes(v.id);return <button key={v.id} className="kindTile" style={{'--i':Math.min(i,8)} as React.CSSProperties} aria-pressed={on} onClick={()=>pick(v.id)}>
      <span className="kindPhoto"><Pic id={v.photo} eager/>{on&&<i><Check size={14} strokeWidth={3}/></i>}</span><span>{v.name}</span></button>})}</div>
  </div></div></div>
}
function PickList({data,set,done}:{data:Saved,set:(f:(d:Saved)=>Saved)=>void,done:()=>void}){
  const [open,setOpen]=useState<{id:string,shut:boolean}|null>(null)
  const hold=useRef<{el:Element,y:number}|null>(null)
  // Another crop's drawer closing above would pull the page up under the finger: the tapped tile is put back where it was.
  React.useLayoutEffect(()=>{
    if(hold.current){const moved=hold.current.el.getBoundingClientRect().top-hold.current.y;if(Math.abs(moved)>1)scrollBy(0,moved);hold.current=null}
    if(!open?.shut)return
    const t=setTimeout(()=>setOpen(null),230);return ()=>clearTimeout(t)
  },[open])
  const look=(id:string,at:Element)=>{
    if(open?.id===id&&!open.shut)return setOpen({id,shut:true})
    hold.current={el:at,y:at.getBoundingClientRect().top};setOpen({id,shut:false})
  }
  const months=guideMonths(monthsOf(),cardsOf().map(c=>c.row))
  const on=(r:Row)=>isPicked(data,r.id)
  const count=cardsOf().filter(c=>on(c.row)).length
  const tap=(r:Row)=>set(d=>tapPick(d,r.id))
  const heart=(r:Row,id:string)=>set(d=>{
    const now=d.hearts[r.id]||[],next=now.includes(id)?now.filter(x=>x!==id):[...now,id]
    return {...d,hearts:{...d.hearts,[r.id]:next},picks:next.length&&!on(r)?{...d.picks,[r.id]:'yes'}:d.picks}
  })
  const go=()=>{
    set(d=>{const saved:Saved={...d,retaking:false,step:0,status:'done'},next=landing(saved);return {...next,calendar:{...next.calendar!,scope:count?'My picks':'All'}}})
    done()
  }
  const groups=[...new Set(cardsOf().map(c=>groupOf(c.row)))]
  return <div className="calendar planningPage pickPage">
    <header className="top"><Brand/><button className="browseKey" onClick={go}>{count?'Next':'Skip'}<ArrowRight size={16}/></button></header>
    <main>
      <h1>What would you use?</h1>
      <Steps at={0} done={[]} steps={[{name:'Pick'},{name:'Amounts',go},{name:'Send'}]}/>
      {groups.map(g=><section key={g} aria-label={g}><h2 className="kitchenGroup">{g}</h2>
        <div className="wishGrid">{cardsOf().filter(c=>groupOf(c.row)===g).map(({row:r})=>{
          const peek=r.varieties.length>1?[...new Set(r.varieties.map(v=>v.photo))].filter(id=>id&&id!==r.photo&&HAVE.has(id)).slice(0,3):[]
          const mine=open?.id===r.id
          return <React.Fragment key={r.id}><div className={'wish'+(on(r)?' isOn':'')+(mine&&!open!.shut?' isOpen':'')}>
            <button className="wishPick" aria-pressed={on(r)} aria-label={foodName(r)+', '+seasonWords(harvest(r),months)+', '+priceOf(r)} onClick={()=>tap(r)}>
              <span className="wishPhoto"><Pic id={r.photo}/><i>{on(r)?<Check size={19} strokeWidth={3}/>:<Plus size={19} strokeWidth={2.4}/>}</i><span className="priceTag">{priceOf(r)}</span></span>
              <b>{r.name}</b><span className="pickWhen">{seasonWords(harvest(r),months)}</span>
            </button>
            {!!peek.length&&<button className="peek" aria-expanded={mine&&!open!.shut} aria-label={r.varieties.length+' kinds of '+foodName(r)} onClick={e=>look(r.id,e.currentTarget)}>
              {mine&&!open!.shut?<span className="foldKey"><ChevronDown size={19} strokeWidth={2.6}/></span>:<>{peek.map(id=><i key={id}><Pic id={id}/></i>)}{r.varieties.length>peek.length&&<em>+{r.varieties.length-peek.length}</em>}</>}</button>}
          </div>{mine&&<KindDrawer row={r} liked={data.hearts[r.id]||[]} shut={open!.shut} pick={id=>heart(r,id)} close={()=>setOpen({id:r.id,shut:true})}/>}</React.Fragment>})}</div></section>)}
    </main>
    <Coach/>
    {!!count&&<div className="unsentBar"><span><b>{count} picked</b></span><button className="btn main" onClick={go}>Set amounts<ArrowRight size={17}/></button></div>}
  </div>
}
function Interview({ data, set, done }: { data: Saved, set: (f: (d: Saved) => Saved) => void, done: () => void }) {
  const cards = cardsOf()
  const index = Math.min(data.step, cards.length - 1)
  const card = cards[index]
  const answer = data.picks[card.key]
  const top = useRef<HTMLHeadingElement>(null)
  useEffect(() => { top.current?.focus({ preventScroll: true }); window.scrollTo(0,0) }, [index])
  const answerWith = (a: Answer) => {
    const picks = { ...data.picks, [card.key]: a }
    const missing = cards.findIndex(c=>!['yes','no','maybe','later'].includes(picks[c.key]))
    const complete = data.retaking?index===cards.length-1:missing<0 && (!answer || index===cards.length-1)
    const next = data.retaking?index+1:missing>=0 ? missing : index+1
    set(d=>{
      const saved:Saved={...d,picks,retaking:!!data.retaking&&!complete,step:complete?0:next,status:complete?'done':'picking'}
      return complete?landing(saved):saved
    })
    if (complete) done()
  }
  const back = () => set(d => ({ ...d, step: Math.max(0, index - 1) }))
  const heart = (row: string, id: string) => set(d => {
    const now = d.hearts[row] || []
    return { ...d, hearts: { ...d.hearts, [row]: now.includes(id) ? now.filter(x => x !== id) : [...now, id] } }
  })
  const r = card.row
  const micro = card.section === 'micro'
  const {weekly,name,unit,price:unitCost,varieties:items,photo}=r
  const price=money(unitCost)
  const basis=unitOf(r,1)==='each'?'each':'per '+unitOf(r,1)
  const picture = !!photo && HAVE.has(photo)
  const Symbol = ICON[card.section]
  useEffect(() => {
    const next = cards[index+1]
    if (!next || (navigator as any).connection?.saveData) return
    const id = next.row.photo
    if (!id || !HAVE.has(id)) return
    let image: HTMLImageElement | null = null
    const timer = window.setTimeout(()=>{
      if (document.visibilityState === 'hidden') return
      image = new Image()
      image.fetchPriority = 'low'
      image.src = shot(id,1280)
      image.decode().catch(()=>{})
    }, 240)
    return ()=>{ window.clearTimeout(timer); image = null }
  }, [index])
  return <div className="interview">
    <header className="top">
      <Brand/>
      <button className="browseKey" onClick={()=>{set(d=>landing({...d,retaking:false,status:'done'}));done()}}>Skip to calendar<ArrowRight size={16}/></button>
    </header>
    <Steps at={0} done={[]} steps={[{name:'Pick'},{name:'Amounts'},{name:'Send'}]}/>
    <main className={'card ask' + (!picture ? ' typeCard' : '') + (items.length > 4 ? ' manyTiles' : '')} aria-labelledby="cardName">
      <div className="askBar">
        {index===0?<span className="firstChoice">{cards.length} quick taps</span>:<button className="quiet" onClick={back}><ChevronLeft size={16}/>Back</button>}
        <span className="count"><b><Symbol size={15}/>{groupOf(r)}</b> {index+1} of {cards.length}</span>
      </div>
      <div className="progress" role="progressbar" aria-label="Crop choices" aria-valuenow={index+1} aria-valuemin={1} aria-valuemax={cards.length}><i style={{width:((index+1)/cards.length*100)+'%'}}/></div>
      <div className="askBody">
        {picture && <PhotoArea key={photo} photo={photo} name={name}/>}
        <div className="askSide">
          <div className="cardFacts" key={"facts-"+card.key}>
            {!picture && <span className="typeIcon"><Symbol size={32} strokeWidth={1.5}/></span>}
            <div className="identity">
              <div className="cropName">
                <h2 id="cardName" tabIndex={-1} ref={top}>{name}</h2>
                {items.length===1 && <p className="cultivar">Variety <b>{items[0].name}</b></p>}
              </div>
              <div className="unitPrice"><strong>{price}</strong> <span>{basis}</span></div>
            </div>
            <Availability weekly={harvest(r)}/>
          </div>
          {items.length > 1 && <Tiles key={card.key} items={items} hearts={data.hearts[r.id] || []} onHeart={id => heart(r.id, id)} label={items.length+' varieties'}/>}
          <div className="decision"><div className="prompt" id="askText">Would you use {micro?foodName(r):name.toLowerCase()}?</div>
          <div className="answers" role="group" aria-labelledby="askText cardName">
            <button className="btn pass" aria-pressed={answer === 'no'} onClick={() => answerWith('no')}><X size={16}/>No thanks</button>
            <button className="btn maybe" aria-pressed={answer === 'maybe'} onClick={() => answerWith('maybe')}>Maybe</button>
            <button className="btn main" aria-pressed={answer === 'yes'} onClick={() => answerWith('yes')}><Check size={18}/>Yes</button>
          </div></div>
        </div>
      </div>
    </main>
  </div>
}

// ---------- the calendar ----------
type Month = { y: number, m: number, weeks: number[] }
function monthsOf(): Month[] {
  const out: Month[] = []
  SNAP.mondays.forEach((d: string, i: number) => {
    const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1
    const last = out[out.length - 1]
    if (last && last.y === y && last.m === m) last.weeks.push(i)
    else out.push({ y, m, weeks: [i] })
  })
  return out
}

function peakWeeks(r:Row,month:Month){
  const high=peak(r)
  return month.weeks.filter(i=>r.weekly[i]===high && high>0)
}

type Scope='All'|'My picks'|'My plan'
function selectedFor(r:Row,data:Saved,scope:Scope){
  const ordered=data.requests.some(q=>hasAmount(q)&&q.row===r.id)
  if(scope==='My plan')return ordered
  return scope==='All'||ordered||['yes','maybe','later'].includes(data.picks[r.id])||choicesFor(r).some(v=>data.hearts[r.id]?.includes(v.id))
}
function coverage(r:Row,requests:Req[]){
  const available=harvest(r)
  const high=peak(r)
  return available.map((n,i)=>({
    n,high:n>0&&n===high,planned:shown(r,i,requests)?.amount||0
  }))
}
function guideMonths(months:Month[],rows:Row[]){
  const visible=months.map(m=>rows.some(r=>m.weeks.some(i=>harvest(r)[i])))
  return visible.some(Boolean)?months.slice(visible.indexOf(true),visible.lastIndexOf(true)+1):months
}
function monthTotal(weeks:ReturnType<typeof coverage>,m:Month){
  return m.weeks.reduce((sum,i)=>sum+weeks[i].n,0)
}
// Chefs type an amount for one week, so Season shows one week: the usual one of the month, never above the middle.
function usualWeek(weeks:ReturnType<typeof coverage>,m:Month){
  const some=m.weeks.map(i=>weeks[i].n).filter(Boolean).sort((a,b)=>a-b)
  return some[(some.length-1)>>1]||0
}
// What the kitchen asked for in most weeks of the month.
function usualPlan(weeks:ReturnType<typeof coverage>,m:Month){
  const some=m.weeks.map(i=>weeks[i].planned).filter(Boolean)
  return some.sort((a,b)=>some.filter(n=>n===b).length-some.filter(n=>n===a).length||b-a)[0]||0
}
// Format the sum, so two half-pound weeks still count as a pound.
function seasonFigure(r:Row,n:number){
  if(r.unit!=='lb'&&r.unit!=='oz')return fig(n)
  return n>0&&n<1?'<1':String(Math.floor(n))
}
function seasonQuantity(r:Row,n:number){
  const value=seasonFigure(r,n)
  return (value==='<1'?'under 1':value)+' '+unitOf(r,n)
}
function plannedQuantity(r:Row,n:number,weekly:boolean){
  // Keep the actual order exact even in the expanded Season row.
  if(!weekly&&r.unit==='lb'&&n%1===0.5)return (n>=1?Math.floor(n)+' lb ':'')+'8 oz'
  return quantity(r,n)
}
function GuideMark({weeks,i,top}:{weeks:ReturnType<typeof coverage>,i:number,top:number}){
  const w=weeks[i]
  const classes=['mapMark',w.n&&'on',w.high&&'isPeak',w.planned&&'hasPlan',w.n&&w.n===top&&'raised',
    weeks[i-1]?.n!==top&&'peakStart',weeks[i+1]?.n!==top&&'peakEnd',
    !weeks[i-1]?.n&&'starts',!weeks[i+1]?.n&&'ends']
  return <span className={classes.filter(Boolean).join(' ')}/>
}
function MonthAmount({r,n,weekly=false}:{r:Row,n:number,weekly?:boolean}){
  if(!n)return null
  const value=weekly?String(n).replace('.5','½').replace(/^0½$/,'½'):seasonFigure(r,n)
  const unit=unitOf(r,n)
  const compact=r.unit==='bunch'?'bu':unit==='each'?'ea':unit
  return <span className="mapAmount" data-digits={value.length}>
    <b>{value}</b><span className="fullUnit">{unit}</span><span className="shortUnit" title={unit}>{compact}</span>
  </span>
}
function SeasonGuide({rows,months,data,ask,locate,scope,focus,setFocus,heart,weekly}:any){
  const [open,expand]=useState('')
  const focusMonth=weekly&&(months.find((m:Month)=>m.weeks.includes(focus))||months[0])
  const zoom=!!focusMonth
  const now=weekNow()
  const index=months.indexOf(focusMonth)
  const choose=(i:number)=>{setFocus(months[i]?.weeks[0]??-1);expand('')}
  const visible:Row[]=zoom?rows.filter((r:Row)=>focusMonth.weeks.some((i:number)=>harvest(r)[i])):rows
  const size=zoom?focusMonth.weeks.length:months.length
  return <div className={'seasonMap'+(zoom?' closeMap':'')+(size>9?' longMap':'')} style={{'--cols':size} as any}>
    <div className="mapSticky">
      {zoom?<div className="mapZoom">
        <span>Tap a week to add</span>
        <button className="zoomNav" aria-label="Previous month" disabled={!index} onClick={()=>choose(index-1)}><ChevronLeft size={19}/></button>
        <b aria-live="polite">{MONTH[focusMonth.m]} {focusMonth.y}</b>
        <button className="zoomNav" aria-label="Next month" disabled={index===months.length-1} onClick={()=>choose(index+1)}><ChevronRight size={19}/></button>
      </div>:<div className="guideCaption"><strong>Tap a number</strong></div>}
      <div className="guideKey"><span><i/>Most we can grow</span><span><i/>At peak</span><span><i/>You want</span></div>
      <div className="mapLine mapAxis">
        <span className="axisTitle">{zoom?'Week of':<><ZoomIn size={15}/>Tap a month</>}</span>
        <div className="mapColumns">{zoom?focusMonth.weeks.map((i:number)=><b key={i}>{md(i)}</b>):
          months.map((m:Month,j:number)=><button key={m.weeks[0]} onClick={()=>choose(j)} aria-label={'See '+MONTH[m.m]+' '+m.y+' by week'}>
            <span>{MON[m.m]}</span><b>{MON[m.m][0]}</b></button>)}</div>
      </div>
    </div>
    {!visible.length&&<p className="emptyList">{!rows.length&&scope==='My plan'?'Amounts you enter in Month appear here.':!rows.length&&scope==='My picks'?'Say Yes or Maybe to a crop, or heart a variety, to see it here.':'No harvests for this selection.'}</p>}
    {visible.map((r:Row,j:number)=>{
      const weeks=coverage(r,data.requests)
      const room=remainingFor(r,data.requests)
      // Height follows the visible dates. Dark green always means the season high.
      const marks:typeof weeks=zoom?focusMonth.weeks.map((i:number)=>weeks[i]):weeks
      const top=Math.max(...marks.map(w=>w.n))
      const dates=weeks.flatMap((w,i)=>w.n?[i]:[])
      const totals=months.map((m:Month)=>monthTotal(weeks,m))
      const usual=months.map((m:Month)=>usualWeek(weeks,m))
      const amounts=months.flatMap((m:Month,k:number)=>totals[k]?[MON[m.m]+' '+seasonQuantity(r,totals[k])]:[]).join(', ')
      const highs=dates.filter(i=>weeks[i].high)
      const expanded=open===r.id
      const name=foodName(r)
      const title=<> <span className="thumb"><Pic id={r.photo}/></span><span>{r.name}</span><ChevronDown className="rowMore" size={16} aria-hidden="true"/></>
      const toggleRow=()=>expand(expanded?'':r.id)
      return <React.Fragment key={r.id}>
        {(!j||groupOf(r)!==groupOf(visible[j-1]))&&<h2 className="mapGroup">{groupOf(r)}</h2>}
        {zoom?<div data-crop={r.id} className={'mapLine weekLine seasonRow'+(expanded?' opened':'')}>
          <button className="mapName" aria-expanded={expanded} aria-label={name+' details'} onClick={toggleRow}>{title}</button>
          <div className="mapColumns weekAmounts">
            {focusMonth.weeks.map((i:number,k:number)=>{
              const w=weeks[i]
              return w.n?<button key={i} className="mapChunk supplySpot"
                aria-label={name+', '+md(i)+', '+quantity(r,w.n)+' available'+(w.high?', at peak':w.n===top?', highest this month':'')+(w.planned?', '+quantity(r,w.planned)+' planned':'')+', edit amount'}
                onClick={()=>locate({r,i})}>
                  {/* A week with an amount shows the kitchen's own figure, not the farm's. */}
                  {w.planned?<span className="mine"><MonthAmount r={r} n={w.planned} weekly/></span>:<MonthAmount r={r} n={w.n} weekly/>}
                  <GuideMark weeks={marks} i={k} top={top}/>
                </button>:<span key={i} className="mapChunk noSpot"><span className="mapMark"/></span>
            })}
          </div>
        </div>:<div data-crop={r.id} className={'mapLine seasonRow'+(expanded?' opened':'')}>
          <button className="mapName" aria-expanded={expanded} onClick={toggleRow}
            aria-label={name+', '+weeksText(dates)+'. Peak '+weeksText(highs)+'. Show harvest details'}>{title}</button>
          <div className="mapColumns">{months.map((m:Month,k:number)=>{
            const mine=usualPlan(weeks,m)
            const inside=<>{mine?<span className="mine"><MonthAmount r={r} n={mine} weekly/></span>:<MonthAmount r={r} n={usual[k]} weekly/>}{m.weeks.map(i=><GuideMark key={i} weeks={weeks} i={i} top={top}/>)}</>
            // The first week still open: to come, not planned yet, with enough left. Else the first with a harvest.
            const i=m.weeks.find(w=>w>=now&&weeks[w].n&&!weeks[w].planned&&room[w]>=(r.min||step(r,0)))??
              m.weeks.find(w=>w>=now&&weeks[w].n)??m.weeks.find(w=>weeks[w].n)
            return i==null?<span className="mapChunk" key={m.weeks[0]}>{inside}</span>:
              <button className="mapChunk supplySpot" key={m.weeks[0]} onClick={()=>locate({r,i})}
                aria-label={name+', '+MONTH[m.m]+', '+quantity(r,usual[k])+' in a typical week'+(mine?', you want '+quantity(r,mine):'')+', add an amount'}>{inside}</button>})}</div>
        </div>}
        {expanded&&<div className="mapInfo">
          <div className="mapInfoTop"><b>{name}</b><span>{priceOf(r)}</span></div>
          <p><span>Available</span><b>{weeksText(dates)}</b></p>
          <p><span>{zoom?'Month total':'Month totals'}</span><b>{zoom?quantity(r,totals[index]):amounts}</b></p>
          <p><span>At peak</span><b>{weeksText(highs)} · {zoom?quantity(r,peak(r)):seasonQuantity(r,peak(r))} per week</b></p>
          {data.requests.filter((q:Req)=>q.row===r.id&&hasAmount(q)).map((q:Req)=>
            <p className="infoOrder" key={q.id}><span>Your plan</span><b>{titleFor(r,q)} · {plannedQuantity(r,q.amount,weekly)} · {weeksText(q.weeks)}</b></p>)}
          <button className="openPlan" onClick={()=>ask(r,undefined,focusMonth)}><CalendarDays size={17}/>Plan {r.name.toLowerCase()}</button>
          {!!r.varieties.length&&<VarietyList r={r} data={data} heart={heart} ask={(crop:Row,v:Variety)=>ask(crop,v,focusMonth)}/>}
        </div>}
      </React.Fragment>
    })}
  </div>
}

const smallUnits:Record<string,string>={bunch:'bu',head:'hd',stem:'st',each:'ea',pint:'pt'}
function peakDays(r:Row,month:Month){
  const available=harvest(r)
  const high=peak(r)
  const unit=unitOf(r,1)
  return month.weeks.map(i=>({
    i,n:available[i],unit:smallUnits[unit]||unit,highest:available[i]>0&&available[i]===high
  }))
}
function PeakGallery({rows,month,locate,data,monthAway,showMonths}:any){
  return <div className="peakBoard">
    <div className="peakHeading"><Sun size={19} aria-hidden="true"/><span>Dark green marks peak weeks.</span>{monthAway&&<button onClick={showMonths}><CalendarDays size={16}/>{MON[month.m]}</button>}</div>
    <div className="peakGallery">
      {rows.map((r:Row,j:number)=>{
        const high=peakWeeks(r,month)
        const days=peakDays(r,month)
        const plan=days.filter(d=>d.n&&shown(r,d.i,data.requests)?.amount).map(d=>d.i)
        return <article key={r.id} className="peakTile">
          <button className="peakPicture" aria-label={'Plan '+foodName(r)+', '+quantity(r,peak(r))+' at peak for weeks starting '+weeksText(high)}
            onClick={()=>locate({r,dates:high})}>
            <span className="peakImage"><Pic id={r.photo} card eager={j<6}/>{!!plan.length&&<span className="plannedFlag"><Pencil size={13}/>In plan</span>}</span>
            <span className="peakTitle"><b>{r.name}</b><span>Up to {quantity(r,peak(r))} a week</span></span>
          </button>
          <span className="peakWeeks">Weeks starting in {MON[month.m]}</span>
          <div className="peakBand" role="group" aria-label={'Weekly supply of '+foodName(r)+' in '+MONTH[month.m]}>
            {days.map(({i,n,unit,highest})=>{
              const date=Number(SNAP.mondays[i].slice(8))
              const label=foodName(r)+', week of '+md(i)
              if(!n)return <span key={i} className="peakEmpty" role="img" aria-label={label+', unavailable'}><b>{date}</b><span>—</span></span>
              const planned=plan.includes(i)
              return <button key={i} className={(highest?'bestWeek':'')+(planned?' plannedDay':'')}
                aria-label={'Plan '+label+', '+quantity(r,n)+' available'+(highest?', highest supply':'')+(planned?', in your plan':'')}
                onClick={()=>locate({r,i})}>
                <b>{date}</b>
                <span className="peakQty">{fig(n)} <small>{unit}</small></span>
              </button>
            })}
          </div>
        </article>
      })}
    </div>
  </div>
}


// A date in the month grid sets a draft amount for that date. Retain
// unrelated weeks, other varieties, sent requests and batch history.
function sameDraft(q:any,row:string,variant:string){
  return q.state==='draft' && q.row===row && variantOf(q)===variant
}
function otherWeeks(reqs:Req[],input:any){
  if(!input.monthTap)return reqs
  return reqs.map(q=>sameDraft(q,input.row,input.variant)
    ? {...q,weeks:q.weeks.filter(i=>!input.weeks.includes(i))}:q)
    .filter(q=>!q.row || q.weeks.length)
}
function monthRoom(r:Row,variant:string,reqs:Req[]){
  return remainingFor(r,reqs.filter(q=>!sameDraft(q,r.id,variant)))
}
function weeksFor(r:Row, v:Variety, month?:Month) {
  const indices = month?.weeks || r.weekly.map((_,i)=>i)
  return indices.filter(i=>r.weekly[i]>=(r.min||step(r,0)) && grows(v,i))
}
function VarietyList({ r, data, heart, ask }: any) {
  const hearts = data.hearts[r.id] || []
  return <div className="varList">
    {choicesFor(r).map((v: Variety) => {
      const dates=weeksFor(r,v)
      if (!dates.length) return null
      const on = hearts.includes(v.id)
      return <div key={v.id} className="variety">
        <span className="thumb">{v.id===MIX?<MixPhoto r={r} v={v}/>:<Pic id={v.photo}/>}</span>
        <span className="vName">{v.name}
          <small>{weeksText(dates)}</small>
        </span>
        <button className="heartKey" aria-pressed={on} aria-label={(on ? 'Hearted: ' : 'Heart ') + v.name} onClick={() => heart(r.id, v.id)}><Heart size={18} fill={on ? 'currentColor' : 'none'}/></button>
        <button className="addVar" aria-label={'Plan '+v.name} onClick={()=>ask(r,v)}>Plan<ChevronRight size={15}/></button>
      </div>
    })}
  </div>
}

const quantity=(r:Row,n:number)=>fig(n)+' '+unitOf(r,n)
const hasAmount=(q:Req)=>q.state!=='withdrawn' && q.amount>0
function extraDates(requests:Req[],row:string,variant:string){
  const active=requests.filter(q=>q.state!=='withdrawn'&&q.more?.row===row&&q.more.variant===variant)
  return new Set(active.flatMap(q=>q.more!.weeks))
}
const monthMessages=(requests:Req[],row:string,month:Month)=>requests.filter(q=>
  q.state!=='withdrawn' && q.more?.row===row && q.more.weeks.some(w=>month.weeks.includes(w)))
function Amount({r,n}:{r:Row,n:number}){
  return <>{fig(n)} <small>{unitOf(r,n)}</small></>
}

// A monthly amount belongs to one row. Start with unfilled dates. Never overwrite
// another variety, an earlier submission or a skipped week by filling the gaps.
function monthlyDates(r:Row,v:Variety|undefined,month:Month,requests:Req[],replace=false){
  const variant=v?.id||''
  const harvestDates=v?weeksFor(r,v,month):month.weeks.filter(i=>r.weekly[i]>=(r.min||step(r,0)))
  const room=monthRoom(r,variant,requests)
  const matches=requests.filter(q=>q.row===r.id&&q.state!=='withdrawn'&&(variantOf(q)===variant||!q.amount))
  const saved=harvestDates.filter(i=>matches.some(q=>q.weeks.includes(i)&&(!q.amount||q.state==='sent')))
  const editable=harvestDates.filter(i=>!saved.includes(i)&&room[i]>=(r.min||step(r,0)))
  const filled=editable.filter(i=>matches.some(q=>q.weeks.includes(i)))
  const open=editable.filter(i=>!filled.includes(i))
  const used=filled.map(i=>shown(r,i,matches)?.amount||0)
  const same=used.length>0&&used.every(n=>n===used[0])
  const weeks=replace?editable:open
  const full=harvestDates.filter(i=>!saved.includes(i)&&!editable.includes(i))
  return {weeks,open,filled,saved,full,editable,same,amount:same?used[0]:0,
    max:weeks.length?Math.min(...weeks.map(i=>room[i])):0}
}

type FillState={key:string,value:string}
type FillTools={draft:FillState|null,change:(d:FillState|null)=>void,month:Month,
  requests:Req[],commit:(input:any)=>void,apply:(next:Req[],message:string)=>void,
  report:(s:string)=>void,peakOnly:boolean,repeat:(choice:any)=>void,hold:React.MutableRefObject<boolean>}

// Weekly editors display only the editable amount for THIS variety. The crop's
// availability and aggregate request are calculated independently of that value.
function weeklyQuote(r:Row,v:Variety|undefined,i:number,requests:Req[]){
  const variant=v?.id||''
  const items=requests.filter(q=>q.row===r.id&&q.weeks.includes(i)&&q.state!=='withdrawn')
  const own=items.filter(q=>variantOf(q)===variant)
  const amount=own.filter(q=>q.state==='draft').reduce((n,q)=>n+q.amount,0)
  const booked=own.filter(q=>q.state==='sent').reduce((n,q)=>n+q.amount,0)
  const total=items.reduce((n,q)=>n+q.amount,0)
  const inSeason=r.weekly[i]>=(r.min||step(r,0))&&(!v||grows(v,i))
  const left=floorTo(r,Math.max(0,r.weekly[i]-total))
  return {amount,booked,total,inSeason,left,max:floorTo(r,Math.max(0,r.weekly[i]-total+amount)),
    skipped:own.some(q=>q.amount===0),locked:own.some(q=>q.state==='sent'&&q.amount===0)}
}
function amountCheck(r:Row,value:string){
  const n=Number(value.trim().replace(',','.'))
  const min=r.min||step(r,0)
  const valid=/^(?:\d+\.?\d*|\.\d+)$/.test(value.trim().replace(',','.'))&&Number.isFinite(n)&&n<Number.MAX_SAFE_INTEGER/2
  const error=!value?'':!valid?'Enter a number.':n<min?'Minimum '+quantity(r,min)+'.':
    floorTo(r,n)!==n?(r.unit==='lb'&&n<10?'Use half or whole pounds.':'Use a whole number.'):''
  return {n,min,error}
}
// The kitchen may repeat one exact quantity on open dates only. Never overwrite
// a different saved date or use a short week to lower a chef's chosen amount.
function repeatDates(r:Row,v:Variety|undefined,i:number,n:number,requests:Req[],peakOnly=false){
  const asked=extraDates(requests,r.id,v?.id||'')
  return monthsOf().map(month=>{
    const {open}=monthlyDates(r,v,month,requests)
    const dates=open.filter(w=>w!==i&&!asked.has(w)&&(!peakOnly||r.weekly[w]===peak(r)))
    return {...month,eligible:dates.filter(w=>weeklyQuote(r,v,w,requests).max>=n),
      short:dates.filter(w=>weeklyQuote(r,v,w,requests).max<n)}
  }).filter(m=>m.eligible.length||m.short.length)
}
function RepeatPlan({choice,requests,commit,close}:any){
  const {r,v,i,n,peakOnly}=choice
  const options=repeatDates(r,v,i,n,requests,peakOnly)
  const [dates,setDates]=useState<number[]>(()=>options.find(m=>m.weeks.includes(i))?.eligible||[])
  const flip=(ws:number[])=>setDates(old=>ws.every(w=>old.includes(w))?old.filter(w=>!ws.includes(w)):[...new Set([...old,...ws])])
  const weeks=[i,...dates].sort((a,b)=>a-b)
  const name=v?.name||foodName(r)
  const remaining=options.flatMap(m=>m.short)
  const now=weekNow()
  const all=options.flatMap(m=>m.eligible).filter(w=>w>=now)
  const every=all.length>0&&all.every(w=>dates.includes(w))
  return <Sheet title={'Repeat '+quantity(r,n)} desc={name+' · Including '+md(i)} photo={v?.photo||r.photo} close={close}>
    <div className="repeatAll"><p className="fine">Pick more dates for the same amount.</p>
      <button className="btn" aria-pressed={every} onClick={()=>setDates(every?[]:all)}><Repeat2 size={16}/>Every week</button></div>
    <div className="repeatMonths">
      {options.map(m=>m.eligible.length>0&&<div className="repeatMonth" key={m.y+'-'+m.m}>
        <button className="repeatMonthName" aria-pressed={m.eligible.every(w=>dates.includes(w))} onClick={()=>flip(m.eligible)}>
          {MONTH[m.m]}<Check size={15}/>
        </button>
        <div>{m.eligible.map(w=><button key={w} aria-label={'Repeat on '+md(w)} aria-pressed={dates.includes(w)} onClick={()=>flip([w])}>{Number(SNAP.mondays[w].slice(-2))}</button>)}</div>
      </div>)}
    </div>
    {!!remaining.length&&<p className="fine">Less than {quantity(r,n)} available on {weeksText(remaining)}.</p>}
    <div className="planFoot">
      <button className="btn main wide" disabled={!dates.length} onClick={()=>{
        commit({row:r.id,variant:v?.id||'',weeks,monthTap:true,amount:n})
        close(true)
      }}>Save {weeks.length} {weeks.length===1?'date':'dates'} · {money(weeks.length*n*r.price)}</button>
    </div>
  </Sheet>
}
// Plus and minus move by amounts a kitchen would think in: ones for a little, fives and tens for a lot.
function nudge(r:Row,n:number,max:number,by:number){
  const min=r.min||step(r,0)
  const jump=max<=20?(r.unit==='lb'&&max<=5?.5:1):max<=100?5:10
  const next=by>0?(Math.floor(n/jump+1e-6)+1)*jump:(Math.ceil(n/jump-1e-6)-1)*jump
  if(by<0&&next<min)return n>min?min:0
  return floorTo(r,Math.min(max,Math.max(min,next)))
}
// The same amount for the rest of the season. Open weeks are filled, and weeks set together with this one follow it.
// An amount the kitchen gave a week by itself is never changed, nor is a short week given less than was asked.
function everyWeek(r:Row,v:Variety|undefined,i:number,n:number,requests:Req[],peakOnly=false){
  const now=weekNow()
  const months=repeatDates(r,v,i,n,requests,peakOnly)
  const set=requests.find(q=>sameDraft(q,r.id,v?.id||'')&&q.amount>0&&q.weeks.includes(i))
  const along=(set?.weeks||[]).filter(w=>w!==i&&weeklyQuote(r,v,w,requests).max>=n)
  const weeks=[...new Set([i,...along,...months.flatMap(m=>m.eligible)])].filter(w=>w===i||w>=now).sort((a,b)=>a-b)
  return {weeks,short:months.flatMap(m=>m.short).filter(w=>w>=now).length}
}
function weekField(r:Row,v:Variety|undefined,i:number,t:FillTools,showSupply:boolean){
  const {draft,change,requests,commit,peakOnly,repeat,apply,report,hold}=t
  const variant=v?.id||''
  const key=r.id+'/'+variant+'/'+i
  const active=draft?.key===key
  const name=v?.name||foodName(r)
  const place=name
  const {amount,booked,total,inSeason,left,max,skipped,locked}=weeklyQuote(r,v,i,requests)
  const editable=inSeason&&!locked&&(!peakOnly||r.weekly[i]===peak(r))
  const initial=amount?fig(amount):''
  const value=active?draft.value:initial
  const {n,min,error}=amountCheck(r,value)
  const full=max<min
  const over=!!value&&!error&&n>max
  const ok=editable&&!!value&&!error&&!over
  // A question about the crop carries everything already planned that week. One about a variety carries its own.
  const wanted=n+(variant?booked:total-amount)
  const label=place+', '+md(i)+', amount in '+unitOf(r,2)
  const inputId='date-'+key
  const save=()=>{
    if(ok&&n!==amount)commit({row:r.id,variant,weeks:[i],monthTap:true,amount:n})
    change(null)
  }
  const dismiss=()=>{
    hold.current=true
    ;(document.activeElement as HTMLElement)?.blur()
    hold.current=false
    change(null)
  }
  const remove=()=>{
    apply(otherWeeks(requests,{row:r.id,variant,weeks:[i],monthTap:true}),name+' removed · '+md(i))
    dismiss()
  }
  const context={row:r.id,variant,weeks:[i]}
  const existing=requests.find(q=>moreMatch(q,context))
  const ask=()=>{
    const more={...context,desired:over?wanted:undefined}
    const next=storeQuestion(requests,r,more)
    if(next!==requests)apply(next,'Question saved in Review · '+md(i))
    dismiss()
  }
  const season=active&&ok?everyWeek(r,v,i,n,requests,peakOnly):null
  const repeatable=!!season&&season.weeks.length>1
  const nudged=(by:number)=>{const to=nudge(r,value&&!error?n:0,max,by);change({key,value:to?fig(to):''})}
  const start=()=>{if(!active)change({key,value:initial})}
  const fieldUnit=unitOf(r,Number(value.replace(',','.'))||2)
  const prior=booked>0&&!amount&&!active
  const showUnit=prior||!!value||(!full&&!skipped)
  const size=String(Math.max(1,Math.min(4,value.length)))+'ch'
  const empty = !active&&!value&&!prior&&!full&&!skipped
  const cell=<label key={i} htmlFor={editable?inputId:undefined}
    className={'dateCell'+(!editable?' isOff':'')+(active?' writing':'')+(amount||booked?' filled':'')+(over||error?' over':'')}>
    <span className="dayName">{md(i)}</span>
    {showSupply&&<span className="amountOpen" aria-label={editable?quantity(r,left)+' available':'Unavailable'}>
      {/* What the farm could grow reads as an offer: faint, with its words. The kitchen's own amount is the bold one below. */}
      {editable?<span className="offer">{amount||booked?left?<><b>{fig(left)}</b> left</>:'none left':full?'none left':<>up to <b>{fig(left)}</b></>}</span>:total?<Amount r={r} n={left}/>:'–'}
    </span>}
    {editable?<span className={'amountField'+(empty?' unset':'')+(prior?' previous':'')} style={{'--num':size} as React.CSSProperties}>
      {empty&&<b className="addWord" aria-hidden="true">Add</b>}
      <input id={inputId} type="text" inputMode={r.unit==='lb'?'decimal':'numeric'} enterKeyHint="done" autoComplete="off"
        aria-label={label} aria-describedby={active?'weekFeedback':undefined} aria-invalid={!!error||over}
        value={value} placeholder={prior?fig(booked):skipped?'Skip':full?'Ask':'0'} onFocus={e=>{start();e.currentTarget.select()}}
        onChange={e=>change({key,value:e.currentTarget.value})}
        onKeyDown={e=>{
          if(e.key==='Escape'){e.preventDefault();dismiss()}
          if(e.key==='Enter'){e.preventDefault();if(ok){dismiss();save()}}
        }}
        onBlur={e=>{
          if(hold.current||!active||e.relatedTarget?.closest('.fieldActions'))return
          if(ok)save()
          else if(error||over){report(name+' · '+md(i)+' · '+(error||'More than we can grow.')+' Nothing changed.');change(null)}
          else change(null)
        }}/>
      {showUnit&&<small>{prior?'saved':fieldUnit}</small>}
    </span>:<span className="amountField">{amount+booked?<Amount r={r} n={amount+booked}/>:locked?'Skip':'–'}</span>}
  </label>
  const detail=active&&editable?<div key={key} className="fieldActions monthlyAction" role="group" aria-label={place+' · '+md(i)}
    onMouseDown={e=>{if((e.target as HTMLElement).closest('button'))e.preventDefault()}}>
    <div className="weekAsk">
      <button className="nudge" aria-label="Less" disabled={!n||!!error} onClick={()=>nudged(-1)}><Minus size={22}/></button>
      <div id="weekFeedback" aria-live="polite">
        <strong>{place} · {md(i)}</strong>
        <span className={error||over?'inlineError':''}>
          {error||(full?'You have all we can grow that week. You can ask for more.':over?'That’s '+quantity(r,n-max)+' more than we can grow for you. You can ask.':
            ok?quantity(r,n)+' · '+money(n*r.price):'How many '+unitOf(r,2)+(showSupply?'?':'? Up to '+quantity(r,max)+'.'))}
        </span>
        {booked>0&&<span>{quantity(r,booked)} previously requested. Enter only the additional amount.</span>}
      </div>
      <button className="nudge" aria-label="More" disabled={full||n>=max||!!error} onClick={()=>nudged(1)}><Plus size={22}/></button>
    </div>
    <div className="fieldKeys">
      {(over||full)&&!error?<>
        {!amount&&!skipped&&<button className="textAction" onClick={dismiss}>Cancel</button>}
        <button className="btn main" onClick={ask}>
          {existing&&(existing.state==='sent'||existing.more?.desired===(over?wanted:undefined))?'Done':over?'Ask for '+fig(wanted)+(wanted===n?'':' in all'):'Ask for more'}
        </button></>:ok?<>
        <button className="btn" onClick={()=>{dismiss();save()}}>{repeatable?'Just this week':'Done'}</button>
        {repeatable&&<button className="btn main everyKey" onClick={()=>{
          dismiss()
          commit({row:r.id,variant,weeks:season!.weeks,monthTap:true,amount:n,
            say:name+' · '+quantity(r,n)+' a week · '+season!.weeks.length+' weeks'+(season!.short?' · skipped '+season!.short:'')})
        }}>Every week</button>}</>:!value&&(amount||skipped)?<button className="btn main" onClick={remove}>Remove this week</button>:null}
    </div>
    {(amount||skipped||repeatable||!value)&&!over&&!full&&<div className="fieldMore">
      {value&&(amount||skipped)?<button className="textAction removeDate" onClick={remove}>Remove</button>:null}
      {repeatable&&<button className="textAction repeatDate" onClick={()=>{hold.current=true;(document.activeElement as HTMLElement)?.blur();hold.current=false;repeat({r,v,i,n,peakOnly,key})}}>Pick weeks</button>}
      {!ok&&(!value||!amount&&!skipped)&&<button className="textAction" onClick={dismiss}>Cancel</button>}
    </div>}
    {(amount||skipped)&&(over||full)?<div className="fieldMore"><button className="textAction removeDate" onClick={remove}>Remove</button></div>:null}
  </div>:null
  return {cell,detail}
}

// A grower plan and a delivery request stay independent. The kitchen must explicitly
// open order weeks. No draft amount is copied from a planning cell.
const DeliveryContext=React.createContext<any>(null)
function WeekBand({r,v,tools}: {r:Row,v?:Variety,tools:FillTools}){
  const delivery=React.useContext(DeliveryContext)
  const fields=tools.month.weeks.map(i=>{
    const week=SNAP.mondays[i]
    const match=!v&&delivery&&firstDelivery(delivery.menu,week,r.id)
    if(!match||match.offer.unit!==r.unit)return weekField(r,v,i,tools,!v)
    return {detail:null,cell:<button key={i} className="dateCell liveSlot" aria-label={'Order '+r.name+' for the week of '+md(i)}
      onClick={()=>delivery.open({row:r.id,week,unit:r.unit})}>
      <span className="dayName">{md(i)}</span><span className="amountOpen"><Amount r={r} n={match.offer.remaining/1000}/></span>
      <strong>Order</strong></button>}
  })
  const name=v?.name||foodName(r)
  return <div className={'dateBand'+(r.unit==='lb'?' weightBand':'')} role="group" aria-label={name+' by date'}>
    <div className="dateTrack">{fields.map(w=>w.cell)}</div>
    {fields.map(w=>w.detail)}
  </div>
}

function MixPhoto({r,v}:{r:Row,v:Variety}){
  const week=v.weeks![0]
  return <span className="mixPhoto">{r.varieties.filter(item=>grows(item,week)).slice(0,2).map(item=>
    <span key={item.id}><Pic id={item.photo}/></span>)}</span>
}
function VarietyWeekRow({r,v,data,heart,tools}:any) {
  const favorite=data.hearts[r.id]?.includes(v.id)
  return <div className="varWeek" data-spot={r.id+'/'+v.id}>
    <div className="varIdentity">
      <span className="thumb">{v.id===MIX?<MixPhoto r={r} v={v}/>:<Pic id={v.photo}/>}</span>
      <b>{v.name}<small className="matchContext">{v.id===MIX?'Farm blend':r.name} · {priceOf(r)}</small></b>
      <button className="heartKey" aria-pressed={!!favorite} aria-label={'Favorite '+v.name} onClick={()=>heart(r.id,v.id)}>
        <Heart size={18} fill={favorite?'currentColor':'none'}/>
      </button>
    </div>
    <WeekBand r={r} v={v} tools={tools}/>
  </div>
}
function monthVarieties(r:Row,month:Month,data:Saved,peakOnly=false){
  const hasNamed=data.requests.some(q=>q.row===r.id&&q.variant&&q.state!=='withdrawn')
  const options=r.varieties.length>1||hasNamed?choicesFor(r).filter(v=>weeksFor(r,v,month).some(i=>!peakOnly||r.weekly[i]===peak(r))):[]
  const keep=options.filter(v=>data.hearts[r.id]?.includes(v.id)||data.requests.some(q=>
    q.state!=='withdrawn'&&((q.row===r.id&&q.variant===v.id&&q.weeks.some(w=>month.weeks.includes(w)))||
    (q.more?.row===r.id&&q.more.variant===v.id&&q.more.weeks.some(w=>month.weeks.includes(w))))))
  return {options,keep}
}
function MonthGrid({rows,month,data,heart,review,jump,commit,apply,report,peakOnly,want}:any){
  const [draft,change]=useState<FillState|null>(null)
  const [choice,repeat]=useState<any>(null)
  const hold=useRef(false)
  const tools:FillTools={draft,change,month,requests:data.requests,commit,apply,report,repeat,hold,peakOnly}
  React.useLayoutEffect(()=>{change(null)},[jump])
  React.useLayoutEffect(()=>{
    shelf.monthEditing=!!draft||!!choice
    return ()=>{shelf.monthEditing=false}
  },[draft?.key,choice])
  useEffect(()=>{
    if(!draft||choice)return
    const el=document.querySelector<HTMLElement>('.monthList .fieldActions')
    if(!el)return
    const reveal=()=>{
      if(!el.isConnected)return
      const row=el.closest<HTMLElement>('.monthLine,.varWeek')!
      const band=el.closest<HTMLElement>('.dateBand')!
      const view=window.visualViewport
      const top=Math.max(0,document.querySelector('.calendarKey')?.getBoundingClientRect().bottom||0)+(view?.offsetTop||0)+8
      const bottom=(view?.height||innerHeight)+(view?.offsetTop||0)-12
      const end=el.getBoundingClientRect().bottom
      const first=end-row.getBoundingClientRect().top<=bottom-top?row:band
      const y=first.getBoundingClientRect().top
      const delta=y<top?y-top:end>bottom?Math.min(y-top,end-bottom):0
      if(Math.abs(delta)>1)window.scrollBy({top:delta,behavior:'instant'})
    }
    const frame=requestAnimationFrame(reveal)
    const watch=new ResizeObserver(reveal)
    watch.observe(el)
    window.visualViewport?.addEventListener('resize',reveal)
    return ()=>{
      cancelAnimationFrame(frame)
      watch.disconnect()
      window.visualViewport?.removeEventListener('resize',reveal)
    }
  },[draft?.key,choice])
  const [opened,expand]=useState<string[]>([])
  const intent=useRef<More|undefined>(undefined)
  const intentFor=(row:Row)=>{
    const parts=draft?.key.split('/')
    if(parts?.[0]!==row.id)return
    return {row:row.id,variant:parts[1],weeks:[Number(parts[2])]}
  }
  React.useLayoutEffect(()=>{
    if(jump?.spot.includes('/'))expand(prev=>[...new Set([...prev,jump.spot.split('/')[0]])])
  },[jump])
  return <>{rows.map((r:Row,index:number)=>{
    const {options,keep}=monthVarieties(r,month,data,peakOnly)
    const many=options.length>0
    const open=opened.includes(r.id)
    const visible=open?options:keep
    const hidden=options.length-keep.length
    const hasMix=options.some(v=>v.id===MIX)
    const named=options.length-Number(hasMix)
    const count=named+(named===1?' variety':' varieties')+(hasMix?' + mix':'')
    const notes=monthMessages(data.requests,r.id,month)
    const selected=data.requests.some((q:Req)=>hasAmount(q)&&q.row===r.id&&q.weeks.some(i=>month.weeks.includes(i)))
    const heading=<>
      <span className="thumb"><Pic id={r.photo}/></span>
      <span className="monthIdentity">
        <b>{r.name}<Preference r={r} data={data}/></b>
        {many?<span className="varCount">{open&&hidden?'Hide extra varieties':keep.length&&hidden&&!hasMix?'Show '+hidden+' more':count}{hidden>0&&<ChevronDown size={15}/>}</span>:
          r.varieties.length===1?<span>{r.varieties[0].name}</span>:r.kind==='micro'?<span>Microgreens</span>:null}
      </span>

    </>
    return <React.Fragment key={r.id}><GroupName rows={rows} index={index}/><section className={'row month'+(selected?' requested':'')+(month.weeks.length===5?' fiveDays':'')} style={{'--weeks':month.weeks.length} as any}>
      <div className="monthLine" data-spot={r.id} data-row={r.id}>
        <div className="monthCrop">
          {hidden>0?<button className="head" aria-label={r.name+', '+count+' in '+MONTH[month.m]} aria-expanded={open}
            onClick={()=>expand(prev=>open?prev.filter(id=>id!==r.id):[...prev,r.id])}>{heading}</button>:<div className="head">{heading}</div>}
          <div className="rateAction"><span className="monthRate">{priceOf(r)}</span>
            <button className="moreKey" aria-label={'Want more? '+foodName(r)} onPointerDown={()=>{intent.current=intentFor(r)}} onClick={e=>{
              want(r,e.detail&&intent.current?.row===r.id?intent.current:intentFor(r))
              intent.current=undefined
            }}><MessageCircle size={14}/>Want more?</button>
          </div>
        </div>
        <WeekBand r={r} tools={tools}/>
      </div>
      {notes.map(q=><button className="supplyNote" key={q.id} onClick={()=>q.state==='draft'&&q.more?.weeks.length===1?want(r,q.more):review()}>
        <MessageCircle size={16}/><span><b>Question</b> · {q.more?.desired?quantity(r,q.more.desired)+' total · ':''}{variantFor(r,q.more?.variant)?.name||r.name} · {weeksText(q.more!.weeks.filter(i=>month.weeks.includes(i)))}</span>
        <ChevronRight size={16}/>
      </button>)}
      {!!visible.length&&<div className="varWeekList">
        <p className="sharedNote">{hasMix?'A mix is two or more of these. Every row shares the amount above.':'Every variety shares the amount above.'}</p>
        {visible.map(v=><VarietyWeekRow tools={tools} key={v.id} r={r} v={v} data={data} heart={heart}/>)}
      </div>}
    </section></React.Fragment>
  })}
  {choice&&<RepeatPlan choice={choice} requests={data.requests} commit={commit} close={(saved=false)=>{
    if(saved===true)change(null)
    repeat(null)
  }}/>}</>
}

// A free-form growing suggestion has no harvest date or farm allocation.
function Suggestions({requests,kind,review}:{requests:Req[],kind:Row['kind'],review:()=>void}){
  const notes=requests.filter(q=>!q.row&&!q.more&&q.text&&q.state!=='withdrawn'&&(!q.section||q.section===kind))
  if(!notes.length)return null
  return <button className="growNotes" onClick={review}>
    <MessageSquareText size={19}/>
    <span><b>{notes.length===1?'Your suggestion':'Your suggestions ('+notes.length+')'} · Outside the plan</b>
    <small>{notes.map(q=>q.text).join(' · ')}</small></span><ChevronRight size={17}/>
  </button>
}


// Extra supply is a question for the farm. It never consumes a share or adds to the estimate.
type More = {row:string,variant:string,weeks:number[],desired?:number,total?:boolean}
function moreText(r:Row,variant:string,weeks:number[],desired?:number){
  const v=variantFor(r,variant)
  const crop=variant===MIX?r.name.toLowerCase()+' mix':(v?v.name+' ':'')+(r.kind==='micro'?r.name+' microgreens':r.name.toLowerCase())
  const what=desired ? quantity(r,desired)+' of '+crop+(weeks.length>1?' per week':'') : 'more '+crop
  return 'Could we get '+what+' for '+weeksText(weeks)+'?'
}
function moreMatch(q:Req,context:More){
  const key=q.more
  return q.state!=='withdrawn'&&key?.row===context.row&&key.variant===context.variant&&
    key.weeks.length===context.weeks.length&&key.weeks.every((w,i)=>w===context.weeks[i])
}

function extraQuote(r:Row,variant:string,i:number,requests:Req[],value:string){
  const v=variantFor(r,variant)
  const quote=weeklyQuote(r,v,i,requests)
  const room=variant?quote.max+quote.booked:r.weekly[i]
  const {n,error}=amountCheck(r,value)
  const problem=!quote.inSeason||(variant&&!v)||quote.locked?'Choose another date.':error||
    (value.trim()&&n<=room?'Enter more than '+quantity(r,room)+' here. Use Month for that amount.':'')
  return {room,entered:variant?quote.amount+quote.booked:quote.total,n,problem,extra:value&&!problem?Math.max(0,n-room):0}
}
function storeQuestion(requests:Req[],r:Row,detail:More){
  const old=requests.find(q=>moreMatch(q,detail))
  if(old?.state==='sent')return requests
  const more={...detail,total:true}
  const next:Req={id:old?.id||'question'+Date.now(),state:'draft',row:'',amount:0,weeks:[],unit:r.unit,more,
    text:questionText(r,more)}
  return old?requests.map(q=>q===old?next:q):[...requests,next]
}
function questionText(r:Row,m:More){
  const text=moreText(r,m.variant,m.weeks,m.desired)
  return m.total&&m.desired?text.replace(' for '+weeksText(m.weeks)+'?',' in total for '+weeksText(m.weeks)+'?'):text
}
function WantMore({r,month,requests,close,apply,initial}:any){
  const dates=month.weeks.filter((i:number)=>harvest(r)[i])
  const [i,pick]=useState<number>(initial?.weeks[0]??dates[0])
  const [variant,change]=useState<string>(initial?.variant||'')
  const context={row:r.id,variant,weeks:[i]}
  const prior=(id:string,w:number)=>requests.find((q:Req)=>moreMatch(q,{...context,variant:id,weeks:[w]}))
  const existing=prior(variant,i)
  const [value,type]=useState<string>(existing?.more?.desired?fig(existing.more.desired):'')
  const options=r.varieties.length>1?choicesFor(r).filter(v=>grows(v,i)):[]
  const select=(w:number,id:string)=>{
    const v=variantFor(r,id)
    const target=v&&grows(v,w)?id:''
    pick(w);change(target)
    const desired=prior(target,w)?.more?.desired
    type(desired?fig(desired):'')
  }
  const {room,entered,n,problem,extra}=extraQuote(r,variant,i,requests,value)
  const locked=existing?.state==='sent'
  const save=()=>{
    if(locked||!extra)return
    const next=storeQuestion(requests,r,{...context,desired:n})
    apply(next,'Question saved in Review · '+md(i))
    close()
  }
  return <Sheet title="Want more?" photo={r.photo} desc={foodName(r)} close={close}>
    <div className="extraForm">
      <fieldset><legend>Harvest date</legend><div className="extraDates">
        {dates.map((w:number)=><button key={w} aria-pressed={i===w} onClick={()=>select(w,variant)}>{md(w)}</button>)}
      </div></fieldset>
      {options.length>0&&<label>Crop or variety
        <select value={variant} onChange={e=>select(i,e.target.value)}>
          <option value="">{r.name}</option>{options.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
      </label>}
      <div className="extraBalance"><span>{variant?'For this variety':'Your crop share'}<b>{quantity(r,room)}</b></span><span>In your plan<b>{quantity(r,entered)}</b></span></div>
      <label>Total amount you want
        <span className="extraInput"><input aria-describedby="extraFeedback" inputMode={r.unit==='lb'?'decimal':'numeric'} value={value}
          autoComplete="off" placeholder="0" onChange={e=>type(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')save()}}/>
          <b>{unitOf(r,n||2)}</b></span>
      </label>
      <div className={'extraFeedback'+(problem?' error':'')} aria-live="polite" id="extraFeedback">
        {locked?'You already asked for this date.':problem|| (extra?quantity(r,extra)+' more than we can grow for you. ':'Enter the full amount, including what you’ve already planned. ')}
        {!locked&&!problem&&<span>Only the farm can confirm extra supply. Your plan and estimate stay the same.</span>}
      </div>
      <button className="btn main wide" disabled={locked||!extra} onClick={save}>{existing?'Update question':'Add question to Review'}</button>
    </div>
  </Sheet>
}

const topics=[
  ['Green numbers?','The most we can grow for you in a week.'],
  ['Pick a variety?','Tap the crop’s name.'],
  ['Need more?','Type it anyway, then tap Ask.'],
  ['Change it later?','Any time. Then send again.'],
  ['Crop missing?','Tap Suggest a new variety below.']
]
// ---------- show, don't tell ----------
// One finger taps the next button, with a few words beside it. It never takes a touch, fades by itself,
// and is gone for good once the step is done. "?" shows it again, and so does coming back after an interruption.
type Hint={id:string,at:string,say:string,over?:string,below?:boolean}
const HINTS:Record<string,Hint>={
  yes:{id:'yes',at:'.answers .btn.main',say:'One tap each',over:'.decision'},
  number:{id:'number',at:'.seasonMap .supplySpot',say:'Tap a number'},
  add:{id:'add',at:'.monthList .dateCell:not(.isOff):not(.filled) .amountField',say:'Tap Add'},
  plus:{id:'plus',at:'.fieldActions .nudge[aria-label="More"]:not(:disabled)',say:'How much?',below:true},
  every:{id:'every',at:'.fieldActions .everyKey',say:'Fills the season',below:true},
  next:{id:'next',at:'.backKey',say:'Next crop'},
  send:{id:'send',at:'.unsentBar .btn',say:'Send when ready'},
  crop:{id:'crop',at:'.wish:not(.isOn) .wishPick',say:'Tap what you’d use'},
  amount:{id:'amount',at:'.wish.isOn .wishMore',say:'Amount, if you like'}
}
// What the page is asking for right now. Pure, so it can be tested without a browser.
export function hintFor(has:(selector:string)=>boolean,seen:(id:string)=>boolean):string{
  if(has('.sheet'))return ''
  if(has('.fieldActions'))return has(HINTS.every.at)?'every':has(HINTS.plus.at)?'plus':''
  if(has('.answers'))return 'yes'
  if(has('.pickPage'))return !has('.wish.isOn')?'crop':''
  if(has('.planningPage'))return !has('.wish.isOn')?'crop':!seen('amount')?'amount':has('.unsentBar')?'send':''
  if(has('.unsentBar'))return has('.backKey')?'next':'send'
  if(has('.planFeedback'))return ''
  return has(HINTS.number.at)?'number':has('.monthList')&&!has('.dateCell.filled')?'add':''
}
function Coach(){
  const [spot,place]=useState<{id:string,x:number,y:number,top:number,bottom:number}|null>(null)
  useEffect(()=>{
    const key='lrf-seen:'+(shelf.kitchen?.id||'')
    let seen:string[]=[]
    try{seen=JSON.parse(localStorage.getItem(key)||'[]')}catch{}
    if(!Array.isArray(seen))seen=[]
    const done=(id:string)=>{if(!seen.includes(id)){seen.push(id);try{localStorage.setItem(key,JSON.stringify(seen))}catch{}}}
    const visible=(selector:string)=>[...document.querySelectorAll<HTMLElement>(selector)].find(e=>{
      const b=e.getBoundingClientRect()
      const roof=document.querySelector('.calendarKey,.mapSticky,.planTools')?.getBoundingClientRect()
      const low=(document.querySelector('.unsentBar')&&!e.closest('.unsentBar')?document.querySelector('.unsentBar')!.getBoundingClientRect().top:innerHeight)
      const fixed=!!e.closest('.calendarKey,.unsentBar,.answers')
      return b.width>0&&b.top>=(fixed?0:Math.max(0,roof&&roof.top<200?roof.bottom:0)-2)&&b.top+Math.min(b.height,40)<=low
    })
    let want='',since=0,shown='',until=0,quiet=0,left=0
    const hide=()=>{shown='';place(null)}
    const look=(now=Date.now())=>{
      if(document.hidden)return
      const id=hintFor(q=>!!document.querySelector(q),x=>seen.includes(x))
      if(id!==want){want=id;since=now;if(shown)hide()}
      if(shown){
        if(now>until){done(shown);hide()}
        else{const e=visible(HINTS[shown].at);if(!e)hide();else point(shown,e)}
        return
      }
      if(!id||seen.includes(id)||now-since<700||now<quiet)return
      const e=visible(HINTS[id].at)
      if(e){shown=id;until=now+6600;point(id,e)}
      else if(id==='amount'&&now-since>2500)done(id)   // off the screen, and only a nicety
    }
    const point=(id:string,e:HTMLElement)=>{
      const b=e.getBoundingClientRect(),x=Math.round(b.left+b.width/2),y=Math.round(b.top+b.height/2)
      // The words never sit on the question being asked.
      const over=HINTS[id].over&&document.querySelector(HINTS[id].over!)?.getBoundingClientRect().top
      place(old=>old&&old.id===id&&old.x===x&&old.y===y?old:{id,x,y,top:Math.round(over||b.top),bottom:Math.round(b.bottom)})
    }
    const touch=(e:Event)=>{
      const t=e.target as HTMLElement
      for(const h of Object.values(HINTS))if(t.closest?.(h.at)&&(h.id===want||h.id===shown))done(h.id)
      if(shown){hide();quiet=Date.now()+2500}
    }
    const again=()=>{
      hide();quiet=0
      const id=hintFor(q=>!!document.querySelector(q),x=>x==='amount'&&seen.includes(x))
      if(!id)return
      seen=seen.filter(x=>x!==id);want=id;since=0
      if(!visible(HINTS[id].at))document.querySelector(HINTS[id].at)?.scrollIntoView({block:'center'})
      setTimeout(()=>look(),60)
    }
    // Called away mid-service: the finger picks up where they stopped.
    const back=()=>{
      if(document.hidden){left=Date.now();hide();return}
      if(left&&Date.now()-left>45000){seen=seen.filter(x=>x!==want);since=Date.now()}
    }
    const timer=setInterval(look,150)
    document.addEventListener('pointerdown',touch,true)
    document.addEventListener('visibilitychange',back)
    window.addEventListener('lrf-show-me',again)
    return ()=>{clearInterval(timer);document.removeEventListener('pointerdown',touch,true);document.removeEventListener('visibilitychange',back);window.removeEventListener('lrf-show-me',again)}
  },[])
  if(!spot)return null
  const above=spot.top>110&&!(HINTS[spot.id].below&&spot.bottom<innerHeight-70)
  return createPortal(<div className="coach" aria-hidden="true" data-hint={spot.id}>
    <i className="ripple" style={{left:spot.x,top:spot.y}}/>
    <span className="finger" style={{left:spot.x,top:spot.y}}><Pointer size={34} strokeWidth={1.6}/></span>
    <b className={above?'above':'below'} style={{left:Math.max(86,Math.min(innerWidth-86,spot.x)),top:above?spot.top-10:Math.max(spot.bottom,spot.y+34)+10}}>{HINTS[spot.id].say}</b>
  </div>,document.body)
}
// The whole job in three words. It says where you are, and each step is a way there.
type StepName={name:string,go?:()=>void,label?:string}
function Steps({at,done,steps}:{at:number,done:number[],steps:StepName[]}){
  return <nav className="steps" aria-label="Three steps">
    <ol>{steps.map((x,i)=>{
      const inside=<><i aria-hidden="true">{done.includes(i)?<Check size={13} strokeWidth={3.5}/>:i+1}</i><span>{x.name}</span></>
      return <li key={x.name} className={(at===i?'now':'')+(done.includes(i)?' did':'')} aria-current={at===i?'step':undefined}>
        {x.go?<button onClick={x.go} aria-label={x.label}>{inside}</button>:<span className="stepWord">{inside}</span>}</li>})}</ol>
    <button className="stepHelp" aria-label="Show me what to do" onClick={()=>window.dispatchEvent(new Event('lrf-show-me'))}><CircleHelp size={20}/></button>
  </nav>
}
// The three steps acting themselves out, a word or two each.
function Guide({kind}:{kind:'calendar'|'list'}){
  const list=kind==='list'
  return <ol className="guide" aria-label="How it works in three steps">
    <li><div className="guideArt artPick" aria-hidden="true"><span className="gTile"><Check size={16} strokeWidth={3}/></span><span className="gTile"><Check size={16} strokeWidth={3}/></span><span className="gTile"/></div><b>Tap what you’d use</b></li>
    <li><div className="guideArt artSet" aria-hidden="true"><span className="gRound"><Plus size={16}/></span><span className="gWeeks"><i/><i/><i/><i/></span></div><b>{list?'Amounts, if you like':'Set it once'}</b></li>
    <li><div className="guideArt artSend" aria-hidden="true"><span className="gKey yes">Send</span><span className="gSent"><Check size={18} strokeWidth={3}/></span></div><b>Send</b></li>
  </ol>
}
function HelpKey({words=false,guide='calendar'}:{words?:boolean,guide?:'calendar'|'list'}){
  const [visible,show]=useState(false)
  return <>
    <button className="chefHelp" aria-label="How it works" onClick={()=>show(true)}><CircleHelp size={words?17:20}/><span className={words?'':'wideOnly'}>How it works</span></button>
    {visible&&<HelpSheet guide={guide} close={()=>show(false)}/>}
  </>
}
function HelpSheet({guide,close}:{guide:'calendar'|'list',close:()=>void}){
  const [active,read]=useState('')
  useEffect(()=>{shelf.help=true;return ()=>{shelf.help=false}},[])
  return createPortal(<Sheet title="How it works" close={close}>
    <Guide kind={guide}/>
    {guide==='calendar'&&<div className="helpTopics">{topics.map(([name,body])=>
      <div key={name}>
        <button aria-expanded={active===name} onClick={()=>read(active===name?'':name)}>{name}<ChevronDown size={18}/></button>
        {active===name&&<p>{body}</p>}
      </div>)}</div>}
  </Sheet>,document.body)
}


const sheetTips:Record<string,string>={
  'Your plan':'Tap an item to change it.',
  'Want more?':'Enter the total you need.',
  'My picks':'Yes shows it. No hides it.',
  'Suggest a new variety':'Name it, and when you’d want it.',
  'Find a crop':'Tap a crop to set an amount.'
}
function Sheet({ title, close, children, photo, desc, compact }: any) {
  const [help,showHelp]=useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const was = document.activeElement as HTMLElement
    const el = box.current!
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const active = () => Array.from(el.querySelectorAll<HTMLElement>('button:not(:disabled),textarea,input,select,a[href],summary')).filter(e=>e.getClientRects().length)
    const initialFocus=el.querySelector<HTMLElement>('.findBox input')||active()[0]
    initialFocus?.focus({preventScroll:true})
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      if (e.key !== 'Tab') return
      const controls = active()
      const first=controls[0]
      const last=controls[controls.length-1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus() }
      if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus() }
    }
    addEventListener('keydown', esc)
    return () => {
      document.body.style.overflow = prev
      removeEventListener('keydown', esc)
      was?.focus?.({preventScroll:true})
    }
  }, [])
  return <div className="veil" onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className={'sheet'+(compact?' quickSheet':'')} role="dialog"  aria-modal="true" aria-label={title} ref={box}>
      <div className="sheetHead">{photo && <span className="thumb"><Pic id={photo} eager/></span>}<span className="qName"><h2>{title}</h2>{desc&&<small>{desc}</small>}</span>
        <button className="key" aria-label="Close" onClick={close}><X size={18}/></button>
        {sheetTips[title]&&<button className="key tipKey" aria-label={'Help for '+title} aria-expanded={help} onClick={()=>showHelp(!help)}><CircleHelp size={19}/></button>}
      </div>
      {help&&<div className="sheetTip">{sheetTips[title]}</div>}
      {children}
    </div>
  </div>
}

type PlanLine={key:string,r:Row,v?:Variety,title:string,ids:string[],amounts:Map<number,number>,cost:number,lines:{quantity:string,dates:string}[]}
function planFor(requests:Req[]){
  const map=new Map<string,PlanLine>()
  const questions:Req[]=[]
  const dates=new Set<number>()
  for(const q of requests){
    if(q.state!=='draft')continue
    if(!q.row){
      const m=q.more
      const crop=m&&rowById(m.row)
      questions.push(m&&crop&&m.weeks.length?{...q,text:questionText(crop,m)}:q)
      continue
    }
    const r=rowById(q.row)
    if(!r)continue
    const v=variantFor(r,q.variant)
    const key=r.id+'/'+variantOf(q)
    if(!map.has(key))map.set(key,{r,v,key,title:titleFor(r,q),ids:[],amounts:new Map(),cost:0,lines:[]})
    const line=map.get(key)!
    line.ids.push(q.id)
    q.weeks.forEach(i=>{
      line.amounts.set(i,(line.amounts.get(i)||0)+q.amount)
      if(q.amount)dates.add(i)
      line.cost+=q.amount*r.price
    })
  }
  const groups=[...map.values()]
  for(const g of groups){
    g.amounts=new Map([...g.amounts].sort((a,b)=>a[0]-b[0]))
    const ranges:{weeks:number[],amount:number}[]=[]
    for(const [i,n] of g.amounts){
      const last=ranges[ranges.length-1]
      if(last&&last.amount===n&&last.weeks[last.weeks.length-1]===i-1)last.weeks.push(i)
      else ranges.push({weeks:[i],amount:n})
    }
    g.lines=ranges.map(({weeks,amount})=>({
      quantity:amount?quantity(g.r,amount)+(weeks.length>1?' per week':''):'Skip',
      dates:weeksText(weeks)
    }))
  }
  const first=(g:PlanLine)=>g.amounts.keys().next().value??Infinity
  groups.sort((a,b)=>first(a)-first(b)||a.title.localeCompare(b.title))
  const estimate=groups.reduce((n,g)=>n+g.cost,0)
  return {groups,questions,estimate,dates:dates.size,count:groups.length+questions.length}
}
function planText(plan:ReturnType<typeof planFor>){
  const lines=[SNAP.restaurant.name+' · '+harvestYear()+' harvest plan',SNAP.farm.name]
  for(const g of plan.groups)lines.push('',g.title,...g.lines.map(line=>line.quantity+' · '+line.dates))
  if(plan.estimate)lines.push('','Estimated total '+money(plan.estimate))
  if(plan.questions.length)lines.push('','Questions for the farm',...plan.questions.map(q=>q.text||''))
  return lines.join('\n')
}
// A send is the complete set of requested dates for this restaurant.
// Browser-only preferences, estimates and UI state never cross the wire.
type Item={row:string,variant:string,unit:string,dates:string[],kind:'amount'|'more',amount:number}|{kind:'suggest',text:string}
type Receipt={id:string,at:string,items:Item[]}
function sendItems(requests:Req[]):Item[]{
  const items:Item[]=[]
  for(const q of requests){
    if(q.state!=='draft')continue
    const m=q.more
    if(!q.row&&!m){
      if(q.text?.trim())items.push({kind:'suggest',text:q.text.trim()})
      continue
    }
    const row=m?.row||q.row
    const r=rowById(row)
    if(!r)continue
    items.push({kind:m?'more':'amount',row,variant:(m?m.variant:q.variant)||'',unit:r.unit,
      dates:(m?.weeks||q.weeks).map(i=>SNAP.mondays[i]),amount:m?m.desired||0:q.amount})
  }
  return items
}
function fromReceipt(receipt:Receipt):Req[]{
  return receipt.items.flatMap((item,k):Req[]=>{
    const q:Req={id:receipt.id+'-'+k,row:'',weeks:[],amount:0,state:'draft'}
    if(item.kind==='suggest')return [{...q,text:item.text}]
    const weeks=item.dates.map(date=>SNAP.mondays.indexOf(date)).filter(i=>i>=0)
    const {row,variant,amount,unit}=item
    const r=rowById(row)
    const product=r?titleFor(r,{...q,variant}):row
    const missing=item.dates.filter(date=>!SNAP.mondays.includes(date))
    const changes=missing.map(date=>product+' · '+date+' · '+(item.kind==='more'?'Extra request · ':'')+fig(amount)+' '+unit)
    // Reconciliation consumes these notices once. Never save a negative week index.
    const notices:Req[]=changes.map(text=>({...q,missingDate:text}))
    if(!weeks.length)return notices
    if(item.kind==='more'){
      const more={row,variant,weeks,desired:amount||undefined,total:true}
      return [...notices,{...q,more,unit,text:r?questionText(r,more):'Extra request'}]
    }
    return [...notices,{...q,row,variant,amount,weeks,unit,product}]
  })
}
function sameItems(a:Item[],b:Item[]){
  return a.length===b.length&&a.every((v,i)=>{
    const w=b[i]
    if(v.kind==='suggest'||w.kind==='suggest')return v.kind==='suggest'&&w.kind==='suggest'&&v.text===w.text
    return v.row===w.row&&v.variant===w.variant&&v.kind===w.kind&&v.unit===w.unit&&v.amount===w.amount&&v.dates.join()===w.dates.join()
  })
}
// Amounts stay on this phone until they are sent. True while the farm has not seen what is on the page.
function unsent(data:Saved){
  const items=sendItems(data.requests)
  const sent=data.receipt?.items||[]
  return !!data.conflict||!sameItems(sent,items)
}
function SendPlan({data,set,close}:any){
  const [confirm,ask]=useState(false)
  const prompt=useRef<HTMLDivElement>(null)
  React.useLayoutEffect(()=>{
    if(confirm)prompt.current?.scrollIntoView({block:'nearest'})
  },[confirm])
  const [pending,busy]=useState(false)
  const [failure,explain]=useState('')
  const items=sendItems(data.requests)
  // A withdrawal is a confirmation for the person who just sent it.
  // A new visitor sees a clean plan, even when an empty receipt is stored.
  const [withdrawnHere,acknowledge]=useState('')
  const previous:Receipt|undefined=data.receipt
  const unchanged=previous&&sameItems(previous.items,items)
  const clear=items.length===0
  const changedElsewhere=!!data.conflict
  if(clear&&!previous?.items.length&&!changedElsewhere&&(!withdrawnHere||withdrawnHere!==previous?.id))return null
  if(!shelf.send)return <p className="notice">Sending is unavailable. You can still copy your plan.</p>
  const submit=async()=>{
    if(pending||shelf.sending)return
    const batch={id:crypto.randomUUID(),items}
    busy(true);shelf.sending=true;explain('')
    try{
      const receipt=await shelf.send(batch)
      acknowledge(clear?receipt.id:'')
      set((d:Saved)=>({...d,receipt,conflict:undefined}))
      ask(false)
    }catch(e){
      explain((e as Error).message||'Could not send. Your changes are saved here.')
    }finally{busy(false);shelf.sending=false}
  }
  const label=clear?'Withdraw plan':previous?.items.length?'Send updated plan':'Send to the farm'
  return <div className="delivery">
    {changedElsewhere?<div className="sendConflict">
      <b>A different plan was sent from this link.</b>
      <p>Load it to review the current requests. This replaces the unsent amounts on this device.</p>
      <button className="btn wide" onClick={()=>{
        if(!window.confirm('Replace your local changes with the latest plan?'))return
        set((d:Saved)=>reconcile({...d,requests:fromReceipt(data.conflict),receipt:data.conflict,conflict:undefined}))
      }}>Load current plan</button></div>:
    unchanged?<div role="status" className="ack"><Check size={18}/><span>{clear?'Plan withdrawn':<><b>Sent to the farm</b><small>We’ll reply in Notes.</small></>}</span></div>:
    confirm?<div className="sendCheck" ref={prompt}>
      <b>{clear?'Withdraw these requests?':'Share with '+SNAP.farm.name+'?'}</b>
      <p>{clear?'This removes your previous request from the inbox.':(previous?.items.length?'This replaces your last plan. ':'')+'Amounts and questions help plan the harvest. The farm still needs to confirm availability.'}</p>
      <div><button className="btn" disabled={pending} onClick={()=>ask(false)}>Cancel</button>
        <button className="btn main" disabled={pending} onClick={submit}>{pending?'Saving…':clear?'Withdraw':'Send to farm'}</button></div>
    </div>:<><button className="btn main wide" disabled={pending} onClick={()=>clear?ask(true):submit()}>{pending?'Sending…':label}</button>
      {!clear&&<small className="sendWords">{previous?.items.length?'This replaces your last plan. ':''}We’ll confirm.</small>}</>}
    {failure&&<p role="alert">{failure}</p>}
  </div>
}


function CopyPlan({text}:{text:string}){
  const [state,update]=useState<'ready'|'copied'|'manual'>('ready')
  const field=useRef<HTMLTextAreaElement>(null)
  useEffect(()=>{update('ready')},[text])
  useEffect(()=>{
    if(state==='manual'){field.current?.focus();field.current?.select()}
    if(state==='copied'){const id=setTimeout(()=>update('ready'),3200);return ()=>clearTimeout(id)}
  },[state])
  const copy=async()=>{
    try{await navigator.clipboard.writeText(text);update('copied')}
    catch{update('manual');field.current?.select()}
  }
  const phone=SNAP.farm.phone
  return <div className="planFoot planCopy">
    {state==='manual'&&<><p className="fine">Select the plan and use your device’s Copy command.</p>
      <textarea ref={field} aria-label="Plan text" className="copyField" readOnly value={text} rows={5} onClick={e=>e.currentTarget.select()}/></>}
    <div className="copyActions">
      <button className="btn main wide" onClick={copy}>{state==='copied'?<Check size={18}/>:<Copy size={17}/>}{state==='copied'?'Plan copied':'Copy plan'}</button>
      {phone&&<a className="btn" href={'sms:'+(phone.length===10?'+1':'')+phone+'?&body='+encodeURIComponent(text)}>Open Messages</a>}
    </div>
    <small role="status">{state==='copied'?'Ready to paste into a message.':shelf.send?'':'Your plan is saved on this device only.'}</small>
  </div>
}
function ChangedHarvest({data,set}:any){
  if(!data.changes?.length)return null
  return <section className="changedHarvest">
    <strong>Harvest changed</strong>
    <p>These amounts no longer fit. They’re saved here and excluded from your total.</p>
    {data.changes.map((line:string,i:number)=><div key={i}>{line}</div>)}
    <button className="quiet" onClick={()=>set((d:Saved)=>({...d,changes:[]}))}>Dismiss changes</button>
  </section>
}
function Review({data,set,editWeek,close,find,remove,feedback}:any){
  const plan=planFor(data.requests)
  const history=data.requests.filter((q:Req)=>q.state!=='draft')
  const [open,expand]=useState('')
  const flip=(q:Req)=>set((d:Saved)=>({...d,requests:d.requests.map(t=>t.id===q.id?
    {...t,state:t.state==='sent'?'withdrawn':'sent'}:t)}))
  return <Sheet title="Your plan" close={close}>
    <ChangedHarvest data={data} set={set}/>
    {!!plan.groups.length&&<div className="draftSummary">
      <span><b>{plan.groups.length} {plan.groups.length===1?'item':'items'}{plan.questions.length?' · '+plan.questions.length+(plan.questions.length===1?' question':' questions'):''}</b><small>{plan.dates} harvest {plan.dates===1?'date':'dates'}</small></span>
      <span><small>Estimated total</small><b>{money(plan.estimate)}</b></span>
    </div>}
    {!plan.count&&!data.changes?.length&&<div className="nothingYet"><ShoppingBasket size={28}/><b>No requests yet</b>
      <p>Enter an amount under a harvest date to add it here.</p>
      <button className="btn main" onClick={find}><Search size={17}/>Find a crop</button></div>}
    <div className="planLines">
      {plan.groups.map(g=><section key={g.key} className="planLine">
        <button className="planSummary" aria-expanded={open===g.key} aria-label={'Edit '+g.title} onClick={()=>expand(open===g.key?'':g.key)}>
          <span className="thumb"><Pic id={g.v?.photo||g.r.photo}/></span>
          <span className="planName"><b>{g.title}</b>{g.lines.map(line=><span key={line.dates}>{line.quantity} · <span className="planDates">{line.dates}</span></span>)}</span>
          <span className="linePrice">{money(g.cost)}<ChevronDown size={16}/></span>
        </button>
        {open===g.key&&<div className="lineDetails">
          {[...g.amounts].map(([i,n])=><button key={i} onClick={()=>editWeek(g,i)} aria-label={'Edit '+g.title+' for '+md(i)}>
            <span>{md(i)}</span><b>{n?quantity(g.r,n):'Skip'}</b> Edit<ChevronRight size={16}/></button>)}
          <button className="discard" onClick={()=>{remove(g.ids,g.title);expand('')}}>Remove {g.amounts.size>1?'item':'request'}</button>
        </div>}
      </section>)}
    </div>
    {!!plan.questions.length&&<section className="planQuestions">
      <h3><MessageCircle size={18}/>Questions for the farm</h3>
      <small>Not included in the estimate</small>
      {plan.questions.map(q=><div key={q.id}><span>{q.text}</span><button className="discard" onClick={()=>remove([q.id],'Question')}>Remove</button></div>)}
    </section>}
    {!!history.length&&<details className="requestHistory">
      <summary>Previous requests ({history.length})</summary>
      {history.map((q:Req)=>{
        const r=q.row&&rowById(q.row)
        const restore=q.state==='withdrawn'
        const blocked=restore&&r&&!fits({...q,variant:variantOf(q)},data.requests)
        return <div key={q.id} className="pastLine">
          <span>{r?titleFor(r,q)+' · '+(q.amount?quantity(r,q.amount)+(q.weeks.length>1?' per week':''):'Skip')+' · '+weeksText(q.weeks):q.text}</span>
          <button disabled={!!blocked} onClick={()=>flip(q)}>{blocked?'Unavailable':restore?'Restore':'Withdraw'}</button>
        </div>
      })}
    </details>}
    {feedback}
    <SendPlan {...{data,set,close}}/>
    {!!plan.count&&<CopyPlan text={planText(plan)}/>}
  </Sheet>
}
function Choices({data,set,close,resume}:any){
  const cards=cardsOf()
  const missing=firstUnanswered(data)
  return <Sheet title="My picks" close={close}>
    <button className="photosLink" onClick={resume}>
      <Leaf size={17}/>{missing<0?'Revisit the photos':missing===0?'Choose with photos':'Continue with photos'}<ChevronRight size={17}/>
    </button>
    <div className="choiceList">{cards.map(({key,row:r},j)=>{
      const current=data.picks[key]
      const group=groupOf(r)
      return <React.Fragment key={key}>
        {(!j||groupOf(cards[j-1].row)!==group)&&<h3>{group}</h3>}
        <div className="choiceLine">
          <span className="thumb"><Pic id={r.photo}/></span><b>{r.name}</b>
          <div role="group" aria-label={r.name}>
            {(['no','maybe','yes'] as const).map((answer,k)=><button key={answer}
              aria-label={r.name+' · '+['No thanks','Maybe','Yes'][k]} aria-pressed={current===answer}
              onClick={()=>set((d:Saved)=>{
                const picks={...d.picks}
                if(picks[key]===answer)delete picks[key]
                else picks[key]=answer
                return {...d,picks}
              })}>{['No','Maybe','Yes'][k]}</button>)}
          </div>
        </div>
      </React.Fragment>
    })}</div>
  </Sheet>
}


function Suggest({ set, close, cancel, kind, initial }: any) {
  const [text, setText] = useState(initial||'')
  const add = () => {
    set((d: Saved) => ({ ...d, requests: [...d.requests, { id: 'q' + Date.now(), row: '', weeks: [], amount: 0, section:kind, text: text.trim(), state: 'draft' }] }))
    close()
  }
  return <Sheet title="Suggest a new variety" close={cancel}>
    <label className="field"><span>What would you like the farm to grow?</span>
      <textarea rows={4} value={text} onChange={e => setText(e.target.value)} maxLength={280} placeholder="Crop or variety, dates and amount"/></label>

    <button className="btn main wide" disabled={!text.trim()} onClick={add}>Add suggestion to Review</button>
  </Sheet>
}


function SeasonStrip({months,mi,counts,mode,kind,onPick,onVisibility}:any){
  const strip=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const el=strip.current
    if(!el)return
    const top=document.querySelector('.calendar .top')
    let hidden=false
    const measure=()=>{
      const away=el.getBoundingClientRect().bottom<=(top?.clientHeight||0)+1
      if(away!==hidden){
        hidden=away
        onVisibility(away)
      }
    }
    measure()
    window.addEventListener('scroll',measure,{passive:true})
    window.addEventListener('resize',measure)
    return ()=>{
      window.removeEventListener('scroll',measure)
      window.removeEventListener('resize',measure)
    }
  },[onVisibility])
  const total=Math.max(1,...counts)
  const start=counts.some(Boolean)?Math.min(mi,counts.findIndex(Boolean)):0
  const finish=counts.some(Boolean)?Math.max(mi,counts.length-1-[...counts].reverse().findIndex(Boolean)):counts.length-1
  useEffect(()=>{
    const el=strip.current
    const current=el?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if(el && current && el.scrollWidth>el.clientWidth)el.scrollLeft=current.offsetLeft-(el.clientWidth-current.offsetWidth)/2
  },[mi,kind,mode])
  return <div ref={strip} className="seasonStrip" role="group" aria-label={mode==='Peak'?'Choose a month by items at peak':'Choose a month by items available'}>
    {months.map((m:Month,i:number)=>{
      if(i<start||i>finish)return null
      const n=counts[i]
      const desc=MONTH[m.m]+' '+m.y+', '+n+(n===1?' item':' items')+(mode==='Peak'?' at peak':' available')
      return <button key={m.y+'-'+m.m} aria-label={desc} title={desc} aria-pressed={mi===i}
        onClick={()=>onPick(i)}>
        <b>{n}</b>
        <span aria-hidden="true"><i style={{height:(n/total*100)+'%'}}/></span>
        {MON[m.m]}
      </button>
    })}
  </div>
}

// Search all food by the name a chef knows. Open the matching row on a real harvest date.
function matchesFor(text:string,month:Month){
  const normalize=(s:string)=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
  const parts=normalize(text).split(' ')
  const match=(s:string)=>parts.every(p=>normalize(s).includes(p))
  const hits:{r:Row,v?:Variety,dates:number[],here:boolean}[]=[]
  for(const r of [...ROWS,...MIXES]){
    const main=foodName(r)
    const all=match(main)
    const dates=harvest(r).flatMap((n,i)=>n?[i]:[])
    if(all&&dates.length)hits.push({r,dates,here:dates.some(i=>month.weeks.includes(i))})
    if(all)continue
    for(const v of choicesFor(r)){
      if(!match(v.name+' '+main))continue
      const slots=weeksFor(r,v)
      if(slots.length)hits.push({r,v,dates:slots,here:slots.some(i=>month.weeks.includes(i))})
    }
  }
  return hits.sort((a,b)=>Number(b.here)-Number(a.here)||(a.v?.name||a.r.name).localeCompare(b.v?.name||b.r.name))
}

function Finder({month,go,close,suggest}:any){
  const [term,search]=useState('')
  const hits=matchesFor(term,month)
  return <Sheet title="Find a crop" close={close}>
    <div className="findBox">
      <Search size={19}/>
      <input type="search" placeholder="Crop, variety or microgreen" aria-label="Search crops, varieties and microgreens"
        autoComplete="off" value={term} onChange={e=>search(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter'&&hits.length===1)go(hits[0])}}/>
    </div>
    <div className="findResults">
      {!term.trim()&&<button className="quiet findSuggest" onClick={()=>suggest('')}><MessageSquareText size={17}/>Suggest a new variety</button>}
      {hits.map((hit,k)=>{
        const {r,v,here,dates}=hit
        return <React.Fragment key={r.id+'-'+(v?.id||'')}>
          {(!k||here!==hits[k-1].here)&&<h3>{here?MONTH[month.m]+' harvest':'Other months'}</h3>}
          <button className="findMatch" onClick={()=>go(hit)}>
            <span className="thumb"><Pic id={v?.photo||r.photo}/></span>
            <span><b>{v?.id===MIX?v.name:v?v.name+' · '+r.name:foodName(r)}</b><small>{priceOf(r)} · {weeksText(dates)}</small></span>
            <ChevronRight size={18}/>
          </button>
        </React.Fragment>
      })}
      {!hits.length&&<p className="noResults">No match in the harvest plan.</p>}
      {!!term.trim()&&<button className="quiet" onClick={()=>suggest(term)}><MessageSquareText size={17}/>Suggest a new variety</button>}
    </div>
  </Sheet>
}

type ViewMode='Month'|'Weekly'|'Season'|'Peak'
// The harvest week a chef is in, or 0 before the season. A calendar never opens on a month that is over.
function weekNow(today=new Date()){
  const day=[today.getFullYear(),today.getMonth()+1,today.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
  let at=0
  SNAP.mondays.forEach((d:string,i:number)=>{if(d<=day)at=i})
  return at
}
// Delivery opens two weeks ahead. Before that the order page is empty, so it is not offered.
function deliveryOpen(today?:Date){
  const first=SNAP.mondays.findIndex((_:string,i:number)=>[...ROWS,...MIXES].some(r=>harvest(r)[i]))
  return first>=0&&(today||new Date()).getTime()>=Date.parse(SNAP.mondays[first]+'T00:00:00')-14*86400000
}
function initialCalendar(data:Saved,today?:Date){
  const kinds=offered()
  const old=(data as any).calendar||{}
  const kind=kinds.includes(old.kind)?old.kind:kinds[0]
  const months=monthsOf()
  const now=weekNow(today)
  const from=months.findIndex(m=>m.weeks.includes(now))
  const find=(mine:boolean,start:number)=>months.findIndex((m,k)=>k>=start&&rowsOf(kind).some(r=>
    (!mine||data.picks[r.id]!=='no')&&m.weeks.some(i=>(i>=now||!start)&&harvest(r)[i])))
  const kept=months.findIndex(m=>m.y+'-'+m.m===old.month)
  const mi=[kept>=from?kept:-1,find(true,from),find(false,from),find(false,0)].find(k=>k>=0)??0
  const scope:Scope=old.scope==='All'||old.scope==='My picks'?old.scope:old.scope==='My plan'?'My picks':
    [...ROWS,...MIXES].some(r=>selectedFor(r,data,'My picks'))?'My picks':'All'
  // Weekly keeps its own month.
  const seen=months.findIndex(m=>m.weeks.includes(old.focus))
  const focus=old.mode==='Weekly'&&seen<from?months[mi].weeks[0]:old.focus??-1
  return {kind,mi,scope,focus,mode:(['Month','Weekly'].includes(old.mode)?old.mode:'Season') as ViewMode}
}
function Calendar({ data, set, redo, durable }: { data: Saved, set: (f: (d: Saved) => Saved) => void, redo: (again?:boolean) => void, durable: boolean }) {
  const kinds=offered()
  const months=useMemo(monthsOf,[])
  const start=initialCalendar(data)
  const [mode,setMode]=useState<ViewMode>(start.mode)
  const [kind,setKind]=useState<Row['kind']>(start.kind)
  const [mi,setMi]=useState(start.mi)
  const [scope,setScope]=useState<Scope>(start.scope)
  const [focus,setFocus]=useState<number>(start.focus)
  const [extra,setExtra]=useState<{r:Row,initial?:More}|null>(null)
  const [monthAway,setMonthAway]=useState(false)
  const [menu,setMenu]=useState<any>(null)
  const [checking,setChecking]=useState(false)
  const [menuError,setMenuError]=useState('')
  const loadOffers=async()=>{
    if(checking)return
    setChecking(true);setMenuError('');setMenu(null)
    try{
      const next:any=await orderMenu(shelf.kitchen)
      setMenu(next)
      // Go to the first month that can be ordered, so the dark green weeks are on screen.
      const weeks=next.weeks.filter((w:any)=>w.items.length).map((w:any)=>SNAP.mondays.indexOf(w.week)).filter((i:number)=>i>=0)
      const first=months.findIndex(m=>m.weeks.some(i=>weeks.includes(i)))
      // Never move a chef who is typing or has gone to another month meanwhile.
      if(first>=0&&!shelf.monthEditing&&shelf.cal?.mi===mi&&!month.weeks.some(i=>weeks.includes(i)))setMi(first)
    }
    catch{setMenuError('Ordering unavailable. Your seasonal plan is still here.')}
    finally{setChecking(false)}
  }
  const open=(preferred?:{row:string,week:string,unit:string})=>openOrders(shelf.kitchen,SNAP.restaurant.name,preferred,menu?loadOffers:undefined,{
    tidy:forChef,photo:orderPhoto,unit:(line:any,n:number)=>unitOf([...ROWS,...MIXES].find(r=>(line.row?r.id===line.row:r.name===line.name)&&r.unit===line.unit)||line,n)})
  const [sheet,setSheet]=useState<''|'review'|'suggest'|'choices'|'find'|'more'>('')
  const [suggestion,prefill]=useState('')
  const [jump,pointAt]=useState<{spot:string,i?:number}|null>(null)
  const [showPassed,setShowPassed]=useState(false)
  // The overview a chef tapped in from, so one tap goes back to the same crop.
  const [from,setFrom]=useState<{mode:ViewMode,row:string}|null>(null)
  const [receipt,notice]=useState<{message:string,warning?:boolean,before?:Req[],after?:Req[]}|null>(null)
  const month=months[mi]
  const weekly=mode==='Weekly'
  const season=mode==='Season'||weekly
  const peakOnly=mode==='Peak'
  const passed=(r:Row)=>data.picks[r.id]==='no'&&!data.requests.some(q=>(q.row===r.id||q.more?.row===r.id)&&q.state!=='withdrawn')
  const fitsMonth=(r:Row,m:Month,peaks:boolean)=>peaks?peakWeeks(r,m).length>0:m.weeks.some(i=>harvest(r)[i]||shown(r,i,data.requests))
  const all=season?[...ROWS,...MIXES].filter(r=>harvest(r).some(Boolean)):rowsOf(kind)
  const filtered=all.filter(r=>selectedFor(r,data,scope))
  const base=season?filtered:filtered.filter(r=>fitsMonth(r,month,peakOnly))
  const rows=base.filter(r=>showPassed||!passed(r))
  const counts=season?[]:months.map(m=>filtered.filter(r=>(showPassed||!passed(r))&&fitsMonth(r,m,peakOnly)).length)
  const hiddenCount=base.filter(passed).length
  const plan=planFor(data.requests)
  const waiting=!!shelf.send&&unsent(data)
  const year=harvestYear()
  const close=()=>setSheet('')
  const showMonths=()=>{
    document.querySelector<HTMLElement>('.seasonStrip [aria-pressed=true]')?.focus({preventScroll:true})
    window.scrollTo({top:0,behavior:reduced()?'auto':'smooth'})
  }
  React.useLayoutEffect(()=>{
    const top=document.querySelector<HTMLElement>('.calendar .top')
    if(!top)return
    const measure=()=>top.parentElement?.style.setProperty('--topH',top.offsetHeight+'px')
    const resize=new ResizeObserver(measure)
    resize.observe(top)
    measure()
    return ()=>resize.disconnect()
  },[])
  React.useLayoutEffect(()=>{
    if(!jump)return
    const frame=requestAnimationFrame(()=>{
      const target=Array.from(document.querySelectorAll<HTMLElement>('.monthList [data-spot]')).find(e=>e.dataset.spot===jump.spot)
      if(!target)return
      const input=jump.i==null?null:target.querySelectorAll<HTMLInputElement>('.dateCell')[month.weeks.indexOf(jump.i)]?.querySelector('input')
      target.scrollIntoView({block:'start',behavior:'instant'})
      target.setAttribute('tabindex','-1')
      ;(input||target).focus({preventScroll:true})
      document.querySelectorAll('.monthList .found').forEach(el=>el.classList.remove('found'))
      target.classList.add('found')
    })
    return ()=>cancelAnimationFrame(frame)
  },[jump])
  useEffect(()=>{
    if(!receipt)return
    const t=window.setTimeout(()=>notice(null),4600)
    return ()=>window.clearTimeout(t)
  },[receipt])
  React.useLayoutEffect(()=>{
    shelf.cal={mode,kind,mi,sheet,showPassed}
    pulse()
  },[mode,kind,mi,sheet,showPassed])
  useEffect(()=>{
    set(d=>({...d,calendar:{kind,mode,month:month.y+'-'+month.m,scope,focus}}))
  },[kind,mode,mi,scope,focus])
  const navigate=(next:ViewMode,k:Row['kind']=kind,index=mi)=>{
    if(next==='Weekly')setFocus(months[index].weeks[0])
    if(next!=='Season'&&next!=='Weekly'&&(next!==mode||k!==kind)){
      const visible=(m:Month)=>rowsOf(k).some(r=>selectedFor(r,data,scope)&&(showPassed||!passed(r))&&fitsMonth(r,m,next==='Peak'))
      if(!visible(months[index])){
        const match=months.findIndex(visible)
        if(match>=0)index=match
      }
    }
    setMode(next);setKind(k);setMi(index);pointAt(null);notice(null)
    if(next!=='Month')setFrom(null)
    setMonthAway(false)
    if(next==='Season')setFocus(-1)
    if(next!==mode)window.scrollTo(0,0)
  }
  const goBack=()=>{
    if(!from)return
    const row=from.row
    navigate(from.mode)
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const line=Array.from(document.querySelectorAll<HTMLElement>('[data-crop]')).find(e=>e.dataset.crop===row)
      line?.scrollIntoView({block:'center',behavior:'instant'})
      line?.querySelector('button')?.focus({preventScroll:true})
    }))
  }
  const zoomMonth=(w:number)=>{
    const target=months.findIndex(m=>m.weeks.includes(w))
    if(target>=0)setMi(target)
    setFocus(w)
    setMode('Weekly')
  }
  // iPhones open the keyboard only for a field focused during the tap itself. Hold it open with a stand-in until the week's box is drawn.
  const wakeKeyboard=()=>{
    if(!matchMedia('(pointer:coarse)').matches)return
    const hold=document.createElement('input')
    hold.inputMode='decimal'
    hold.setAttribute('aria-hidden','true')
    hold.tabIndex=-1
    hold.style.cssText='position:fixed;top:40%;left:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px'
    document.body.append(hold)
    hold.focus({preventScroll:true})
    window.setTimeout(()=>hold.remove(),700)
  }
  const locate=({r,v,dates,here,i}:any)=>{
    const chosen=here?mi:months.findIndex(m=>m.weeks.includes(i??dates[0]))
    if(chosen<0)return
    if(i!=null)wakeKeyboard()
    close()
    if(!selectedFor(r,data,scope))setScope('All')
    setKind(r.kind)
    if(passed(r))setShowPassed(true)
    if(season)setFrom({mode,row:r.id})
    setMode('Month');setMi(chosen)
    pointAt({spot:r.id+(v&&(r.varieties.length>1||i!=null)?'/'+v.id:''),i})
  }
  const ask=(r:Row,v?:Variety,focusMonth?:Month)=>{
    const dates=v?weeksFor(r,v):harvest(r).flatMap((n,i)=>n?[i]:[])
    const here=dates.filter(i=>(focusMonth||month).weeks.includes(i))
    if(dates.length)locate({r,v,dates:here.length?here:dates})
  }
  const heart=(row:string,id:string)=>set(d=>{
    const now=d.hearts[row]||[]
    return {...d,hearts:{...d.hearts,[row]:now.includes(id)?now.filter(x=>x!==id):[...now,id]}}
  })
  const report=(message:string)=>notice({message,warning:true})
  const apply=(next:Req[],message:string)=>{
    const before=data.requests
    set(d=>({...d,requests:next}))
    notice({message,before,after:next})
  }
  const undo=()=>{
    if(receipt?.before&&receipt.after===data.requests)set(d=>({...d,requests:receipt.before!}))
    notice(null)
  }
  const commit=(input:any)=>{
    const preserved=otherWeeks(data.requests,input)
    if(!fits(input,preserved)){report('Availability changed. Check this amount.');return}
    const next:Req={id:'q'+Date.now(),row:input.row,variant:input.variant||'',weeks:input.weeks,amount:input.amount,state:'draft'}
    const other=preserved.map(q=>q.row===input.row&&q.state==='draft'&&!q.amount?
      {...q,weeks:q.weeks.filter(i=>!input.weeks.includes(i))}:q).filter(q=>!q.row||q.weeks.length)
    const row=rowById(input.row)!
    next.product=titleFor(row,next)
    next.unit=row.unit
    const name=variantFor(row,input.variant)?.name||foodName(row)
    const when=input.weeks.length>1?input.weeks.length+' dates':md(input.weeks[0])
    apply([...other,next],input.say||name+' · '+quantity(row,input.amount)+(input.weeks.length>1?' per week':'')+' · '+when)
  }
  const remove=(ids:string[],label:string)=>apply(data.requests.filter(q=>!ids.includes(q.id)),label+' removed')
  const feedback=receipt&&<div className={'planFeedback'+(receipt.warning?' warning':'')} role={receipt.warning?'alert':'status'}>
    {receipt.warning?<CircleAlert size={17}/>:<Check size={17}/>}<span>{receipt.message}</span>
    {receipt.before&&receipt.after===data.requests&&<button onClick={undo}>Undo</button>}</div>
  const changeSheet=(s:typeof sheet)=>{notice(null);setSheet(s)}
  const suggest=(s:string)=>{prefill(s);changeSheet('suggest')}
  return <div className={'calendar view'+mode}>
    <header className="top">
      <Brand/>
      <span className="topKeys">
        <NotesButton only="reply"/>
        <button className="findKey" onClick={()=>changeSheet('find')} aria-label="Find a crop or variety"><Search size={20}/><span className="wideOnly">Find a crop</span></button>
        <button className="btn reqKey" onClick={()=>changeSheet('review')} aria-label={'Review plan'+(plan.count?', '+plan.count+(plan.count===1?' item':' items')+(waiting?', not sent yet':', sent'):'')}>
          <ShoppingBasket size={17}/>Review{plan.count>0&&<span className={'badge'+(waiting?'':' isSent')}>{waiting?plan.count:<Check size={13} strokeWidth={3}/>}</span>}
        </button>
      </span>
    </header>
    <Notice durable={durable}/>
    {shelf.ordersEnabled && !SNAP.sample && !SNAP.planning && (deliveryOpen()||hasOrdered(shelf.kitchen?.id)) &&
      <div className="deliveryControls">
        <button className="btn" onClick={()=>open()}><ShoppingBasket size={17}/>Order for delivery</button>
        {mode==='Month'&&<button className="btn" disabled={checking} aria-pressed={!!menu}
          onClick={()=>menu?setMenu(null):loadOffers()}>{checking?'Checking…':menu?'Back to planning':'Show order weeks'}</button>}
        {mode==='Month'&&menu&&<small>Dark green opens an order. Other dates are for planning.</small>}
        {menuError&&<small role="status">{menuError}</small>}
      </div>}
    {!!data.changes?.length&&<button className="changedAlert" onClick={()=>changeSheet('review')}>Harvest changed · Review {data.changes.length} {data.changes.length===1?'date':'dates'}<ChevronRight size={16}/></button>}
    <Steps at={plan.count?waiting?2:-1:1} done={[0,...(plan.count?[1]:[]),...(plan.count&&!waiting?[2]:[])]} steps={[
      {name:'Pick',go:()=>redo(true),label:'Pick. Change your crops'},
      {name:'Amounts',go:()=>navigate('Season'),label:'Amounts. See the season'},
      {name:plan.count&&!waiting?'Sent':'Send',go:()=>changeSheet('review'),label:'Send. Review your plan'}]}/>
    <div className="calendarBar">
      <h1>{season?'Season guide':MONTH[month.m]+' '+month.y}{season&&<small> {year}</small>}</h1>
      <button className="retakeInterview" onClick={()=>redo(true)}><Repeat2 size={16} aria-hidden="true"/>Change picks</button>
      <div className="calMode" role="group" aria-label="Calendar view">
        <button aria-pressed={mode==='Season'} onClick={()=>navigate('Season')}><ChartNoAxesGantt size={18}/>Season</button>
        <button aria-pressed={mode==='Month'} onClick={()=>navigate('Month')}><CalendarDays size={17}/>Month</button>
        <button aria-pressed={weekly} onClick={()=>navigate('Weekly')}><CalendarRange size={17}/>Week</button>
      </div>
    </div>
    <div className="scopeBar" role="group" aria-label="Filter crops">
      {(['My picks','All'] as Scope[]).map(s=><button key={s} aria-pressed={scope===s} onClick={()=>{
        setScope(s)
        setShowPassed(false)
        if(!season&&s!=='All'){
          const candidates=all.filter(r=>!passed(r)&&selectedFor(r,data,s))
          const hasMatch=(m:Month)=>candidates.some(r=>fitsMonth(r,m,peakOnly))
          const first=months.findIndex(hasMatch)
          if(first>=0&&!hasMatch(month))setMi(first)
        }
      }}>{s==='My picks'?<Heart size={16}/>:null}{s==='All'?'Everything':s}</button>)}
    </div>
    {!season&&(kinds.length>1||peakOnly)&&<div className="cropModes" role="group" aria-label="Category">
      {kinds.map(k=><button className="categoryKey" key={k} aria-pressed={kind===k} onClick={()=>navigate(mode,k)}>
        {React.createElement(ICON[k],{size:17,"aria-hidden":true})}{SECTION[k]}</button>)}
      {peakOnly&&<button className="choicesKey" onClick={()=>changeSheet('choices')}><SlidersHorizontal size={16}/>My choices</button>}
    </div>}
    {!season&&<SeasonStrip months={months} mi={mi} onVisibility={setMonthAway} counts={counts} kind={kind} mode={mode} onPick={(i:number)=>navigate(mode,kind,i)}/>}
    <div className={season?'guideHolder':peakOnly?'peakHolder':'list card monthList'}>
      {mode==='Month'&&<div className="calendarKey">
        <div className="monthKey" aria-label="Date colors"><span><i/>We can grow</span><span><i/>You want</span></div>
        {from?<button className="choicesKey backKey" onClick={goBack}><ChevronLeft size={16}/>{from.mode==='Weekly'?'Weekly':'Season'}</button>:monthAway?<button className="choicesKey" aria-label={'Change month, currently '+MONTH[month.m]} onClick={showMonths}><CalendarDays size={16}/>{MON[month.m]}</button>:null}
      </div>}
      {mode==='Month'&&<Suggestions kind={kind} requests={data.requests} review={()=>changeSheet('review')}/>}
      {season?<SeasonGuide {...{scope,focus,data,ask,locate,heart,weekly}} setFocus={zoomMonth} months={guideMonths(months,all)}
        rows={rows}/>:
        !rows.length?<p className="emptyList">{hiddenCount?'You passed on these crops.':scope!=='All'?'No matches here. Choose All to see every crop.':peakOnly?'No peak harvests this month.':'No harvests in this month.'}</p>:
        peakOnly?<PeakGallery {...{month,rows,locate,data,monthAway,showMonths}}/>:
        <DeliveryContext.Provider value={menu?{menu,open}:null}><MonthGrid key={kind+'-'+mi} {...{commit,apply,report,jump,rows,month,data,heart,peakOnly}} review={()=>changeSheet('review')}
          want={(r:Row,initial?:More)=>{setExtra({r,initial});changeSheet('more')}}/></DeliveryContext.Provider>}
      {hiddenCount>0&&<button className="quiet passed" onClick={()=>setShowPassed(!showPassed)}>{showPassed?'Hide passed items':'Show '+hiddenCount+(hiddenCount===1?' item':' items')+' you passed on'}</button>}
    </div>
    {sheet==='more'&&extra&&<WantMore {...extra} {...{month,close,apply}} requests={data.requests}/>}


    <div className="bottomActions">
      <button className="quiet" onClick={()=>suggest('')}><MessageSquareText size={17}/>Suggest a new variety</button>
      <NotesButton/>
      <HelpKey words/>
      <button className="quiet retakeLow" onClick={()=>redo(true)}><Repeat2 size={17} aria-hidden="true"/>Change picks</button>
    </div>
    <p className="foot">{SNAP.farm.name} · {year} plan{SNAP.updated?' · Updated '+md2(SNAP.updated):''}</p>
    {!sheet&&waiting&&<div className="unsentBar">
      <span><b>Not sent yet</b>{plan.count?plan.count+(plan.count===1?' item':' items')+' in your plan':'Your plan changed'}</span>
      <button className="btn" onClick={()=>changeSheet('review')}>Review &amp; send</button>
    </div>}
    {!sheet&&feedback}
    {sheet==='review'&&<Review {...{data,set,close,remove,feedback}} editWeek={(g:PlanLine,i:number)=>locate({r:g.r,v:g.v,i})} find={()=>changeSheet('find')}/>}
    {sheet==='choices'&&<Choices {...{data,set,close}} resume={()=>redo()}/>}
    {sheet==='find'&&<Finder month={month} close={close} go={locate} suggest={suggest}/>}
    {sheet==='suggest'&&<Suggest initial={suggestion} kind={kind} set={set} close={()=>{close();notice({message:'Suggestion added to Review'})}} cancel={close}/>}
  </div>
}

// Orders picture a crop as the calendar does: the variety, then the crop, and only files that exist.
function orderPhoto(row:any,variety?:string){
  const known=rowById(row.row)
  const ids=[known?.varieties.find(v=>v.id===variety)?.photo,known?.photo,row.photo]
  const id=ids.find(id=>id&&HAVE.has(id))
  return id?shot(id,640):''
}
const md2 = (iso: string) => MON[+iso.slice(5, 7) - 1] + ' ' + +iso.slice(8, 10)

type Product = {name:string,kind:Row['kind'],photo:string,scheduled:boolean,varieties:string[]}
type Wish = {on:boolean,varieties:string[],amount:string,unit:string,months:number[],note:string}
type WishCrop = {key:string,name:string,food:string,kind:Row['kind'],photo:string,photoKey:string,scheduled:boolean,varieties:string[],shots:string[],group:string,order:number}
type Note = {id:string,side:'farm'|'chef',text:string,at:string,planning:boolean}

function FarmNotes({close}:{close:()=>void}){
  const [notes,show]=useState<Note[]>(shelf.notes)
  const [text,write]=useState('')
  const [error,explain]=useState('')
  const [pending,busy]=useState(false)
  const [sent,confirm]=useState(false)
  const retry=useRef({text:'',id:''})
  const message=text.trim()
  useEffect(()=>{
    shelf.writing=true
    return ()=>{shelf.writing=false}
  },[])
  const send=async()=>{
    if(!message||pending||shelf.sending)return
    if(retry.current.text!==message)retry.current={text:message,id:crypto.randomUUID()}
    busy(true)
    shelf.sending=true
    explain('')
    try{
      show(await shelf.sendNote(message,retry.current.id))
      write('')
      confirm(true)
      retry.current={text:'',id:''}
    }catch(e){
      explain((e as Error).message)
    }finally{
      busy(false)
      shelf.sending=false
    }
  }
  return <Sheet title="Notes with the farm" close={close} desc={SNAP.restaurant.name}>
    <div className="noteForm">
      <div className="noteLog" role="log">
        {!notes.length&&<p>Ask about a crop, harvest date or menu idea.</p>}
        {[...notes].reverse().map(n=><div key={n.id} className={n.side}>
          <small>{n.side==='chef'?'You':SNAP.farm.name} · {new Date(n.at).toLocaleDateString()}</small>
          <p>{n.text}</p></div>)}
      </div>
      {sent&&<b role="status">Note sent</b>}
      <label>Note to the farm<textarea rows={3} maxLength={1100} value={text} onChange={e=>{write(e.target.value);confirm(false)}}/></label>
      {error&&<div role="alert">{error}</div>}
      <button className="btn main wide" disabled={pending||!message} onClick={send}>{pending?'Sending…':'Send note'}</button>
    </div>
  </Sheet>
}

function NotesButton({only}:{only?:'reply'}){
  const [open,setOpen]=useState(false)
  const last=shelf.notes?.[shelf.notes.length-1]
  if(!shelf.sendNote||only&&last?.side!=='farm')return null
  return <>
    <button className="farmNotes" onClick={()=>setOpen(true)}><MessageCircle size={17}/>{last?.side==='farm'?'Farm replied':'Notes'}</button>
    {open&&<FarmNotes close={()=>setOpen(false)}/>}
  </>
}

// ---------- season planning: a list of what to grow ----------
const photoSlug=(name:string)=>name.toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'')
// A crop's own photo, else its first variety with one. A stand-in from another crop is never used.
function wishCrop(c:Product):WishCrop{
  const name=cropName(c.name)
  const micro=c.kind==='micro'
  const labels=c.varieties.map(v=>v.replace(/[®™]/g,'').replace(/\s+F1\b/g,'').trim())
  const ids=[c.photo,(micro?'m_':'')+photoSlug(name),...labels.flatMap(v=>[photoByLabel.get(keyFor(c.name,v)),'v_'+photoSlug(v)]),...(standIn[c.photo]||[])]
  const row={id:c.photo,kind:c.kind,photo:c.photo} as Row
  const picture=(id?:string)=>{const found=lookalike[id||'']||sameShot[id||'']||id||'';return HAVE.has(found)?found:''}
  return {key:c.kind+':'+c.name,photoKey:c.photo,name,kind:c.kind,scheduled:c.scheduled,
    food:micro&&!/shoots|wheatgrass/i.test(name)?name+' microgreens':name,
    photo:ids.map(id=>lookalike[id||'']||id).find(id=>id&&HAVE.has(id))||'',varieties:chefNames(c.varieties),shots:labels.map(v=>picture(photoByLabel.get(keyFor(c.name,v)))||picture('v_'+photoSlug(v))),group:groupOf(row),order:orderOf(row)}
}
// How a kitchen buys it, where that is not by the pound. The chef can change it.
const soldAs:Record<string,string>=Object.fromEntries([
  ['heads',['bok_choy','broccoli','cabbage','cauliflower','celery','lettuce','little_gem_lettuce','salanova_lettuce']],
  ['bunches',['cilantro','dill','kale','parsley','radishes','rainbow_carrots_bunched','scallion','swiss_chard']],
  ['each',['fennel','sweet_corn']]
].flatMap(([unit,ids]:any)=>ids.map((id:string)=>[id,unit])))
// The crop's own picture is of this very variety.
const sameShot:Record<string,string>={v_boldor:'beets',v_bolero:'cilantro',v_pancho:'tomatillo',v_pea_dwarf_grey_sugar:'m_pea_shoots',v_spicy_micro_mix:'m_spicy_greens'}
// The same food under two names in the seed library.
const standIn:Record<string,string[]>={mini_cucumber:['v_katrina'],hakurei_turnip:['v_hakurei'],salanova_lettuce:['v_salanova_green_sweet_crisp'],rainbow_carrots_bunched:['v_glow_stix_sunrise_mix']}
const wishKey=()=>'lrf-wish:'+(shelf.kitchen?.id||'')+':'+harvestYear()
function WishSheet({crop,wish,change,close}:{crop:WishCrop,wish:Wish,change:(w:Wish)=>void,close:()=>void}){
  const edit=(part:Partial<Wish>)=>change({...wish,...part,on:true})
  const flip=<T,>(list:T[],x:T)=>list.includes(x)?list.filter(y=>y!==x):[...list,x]
  // Varieties with a picture come first. A long list opens on six, and on every one already chosen.
  const [every,showAll]=useState(false)
  const kinds=crop.varieties.map((name,i)=>({name,shot:crop.shots[i]})).sort((a,b)=>Number(!a.shot)-Number(!b.shot))
  const shown=every||kinds.length<=7?kinds:kinds.filter((v,i)=>i<6||wish.varieties.includes(v.name))
  const pick=(v:string)=>edit({varieties:flip(wish.varieties,v)})
  const plain=shown.filter(v=>!v.shot)
  const [noting,note]=useState(!!wish.note)
  const bump=(by:number)=>{const n=Number(wish.amount)||0,by1=n+(by<0?-.01:0)<10?1:n<50?5:10,to=by>0?(Math.floor(n/by1)+1)*by1:(Math.ceil(n/by1)-1)*by1;edit({amount:to>0?String(to):''})}
  const units=['lb','oz','bunches','heads','each','pints','flats','trays','stems']
  return <Sheet title={crop.name} close={close} photo={crop.photo} desc={crop.scheduled?'Already on our '+harvestYear()+' plan':crop.group}>
    <div className="wishForm">
      {kinds.length===1&&<p className="oneVariety">Variety <b>{kinds[0].name}</b></p>}
      {kinds.length>1&&<fieldset><legend>Any favorites? <small>Optional</small></legend>
        <div className="wishKinds">{shown.filter(v=>v.shot).map(v=><button key={v.name} aria-pressed={wish.varieties.includes(v.name)} onClick={()=>pick(v.name)}>
          <span className="kindPhoto"><Pic id={v.shot} eager/>{wish.varieties.includes(v.name)&&<i><Check size={14} strokeWidth={3}/></i>}</span><span>{v.name}</span></button>)}</div>
        {(!!plain.length||shown.length<kinds.length)&&<div className="wishChips">
          {plain.map(v=><button key={v.name} aria-pressed={wish.varieties.includes(v.name)} onClick={()=>pick(v.name)}>{v.name}</button>)}
          {shown.length<kinds.length&&<button className="moreKinds" onClick={()=>showAll(true)}>{kinds.length-shown.length} more<ChevronDown size={16}/></button>}
        </div>}
      </fieldset>}
      <fieldset><legend>When? <small>{wish.months.length?'':'Any time'}</small></legend><div className="requestMonths">
        {MON.map((m,i)=><button key={m} aria-label={MONTH[i]} aria-pressed={wish.months.includes(i)} onClick={()=>edit({months:flip(wish.months,i).sort((a,b)=>a-b)})}>{m}</button>)}
      </div></fieldset>
      <fieldset><legend>About how much a week? <small>Optional</small></legend><div className="wishAmount">
        <button className="nudge" aria-label="Less" disabled={!Number(wish.amount)} onClick={()=>bump(-1)}><Minus size={22}/></button>
        <input type="text" inputMode="decimal" enterKeyHint="done" autoComplete="off" aria-label={'Weekly amount of '+crop.food} placeholder="0" value={wish.amount}
          onChange={e=>{const v=e.target.value.replace(',','.');if(/^\d{0,5}(\.\d?)?$/.test(v))edit({amount:v})}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
        <button className="nudge" aria-label="More" onClick={()=>bump(1)}><Plus size={22}/></button>
        <select aria-label="Unit" value={wish.unit} onChange={e=>edit({unit:e.target.value})}>{units.map(u=><option key={u}>{u}</option>)}</select>
      </div></fieldset>
      {!noting?<button className="textAction addNote" onClick={()=>note(true)}><MessageSquareText size={17}/>Add a note</button>:
      <label className="wishNote">Anything we should know? <input type="text" maxLength={160} placeholder="Size, use, a dish" value={wish.note} onChange={e=>edit({note:e.target.value})}/></label>}
      <div className="wishFoot">
        {wish.on&&<button className="btn" onClick={()=>{change({...wish,on:false});close()}}>Remove</button>}
        <button className="btn main" onClick={()=>{if(!wish.on)change({...wish,on:true});close()}}>{wish.on?'Done':'Add to my list'}</button>
      </div>
    </div>
  </Sheet>
}
function ListSheet({list,crops,set,open,close,send,pending,error,waiting}:any){
  const mine:WishCrop[]=wished(list,crops)
  const empty=!mine.length&&!list.note.trim()
  return <Sheet title="Your list" close={close} desc={'Season planning · '+harvestYear()}>
    <div className="wishList">
      {empty&&<div className="nothingYet"><Leaf size={28}/><b>{list.sent?'Your list is empty':'Nothing on your list yet'}</b><p>{list.sent?'The farm still has the one you sent.':'Tap the crops you would use.'}</p></div>}
      {mine.map(c=><div className="wishRow" key={c.key}>
        <button className="wishEdit" onClick={()=>open(c)} aria-label={'Edit '+c.food}>
          <span className="thumb"><Pic id={c.photo}/></span>
          <span><b>{c.food}</b><small>{wishText(list.picks[c.key])||'Any time, any amount'}</small></span></button>
        <button className="key" aria-label={'Remove '+c.food} onClick={()=>set((l:any)=>({...l,picks:{...l.picks,[c.key]:{...l.picks[c.key],on:false}}}))}><X size={17}/></button>
      </div>)}
      {(!empty||!!list.note)&&<label className="wishNote">Anything else for the farm?
        <textarea rows={2} maxLength={1000} placeholder="A crop you don’t see, menu dates, a question" value={list.note} onChange={e=>set((l:any)=>({...l,note:e.target.value}))}/></label>}
      {error&&<div role="alert">{error}</div>}
      <div className="planFoot">{waiting?<button className="btn main wide" disabled={pending||!shelf.sendNote} onClick={send}>
          {pending?'Sending…':empty?'Tell the farm to drop it':list.sent?'Send updated list':'Send to the farm'}</button>:
        list.sent?<div role="status" className="ack"><Check size={18}/><span><b>Sent to the farm</b><small>We’ll reply in Notes.</small></span></div>:
        <button className="btn wide" onClick={close}>Pick crops</button>}
        {waiting&&!empty&&<small>This helps us plan. It isn’t an order.</small>}</div>
    </div>
  </Sheet>
}
function Planning(){
  const {mode}:{mode:string}=SNAP.planning
  const crops:WishCrop[]=SNAP.planning.crops
  const [list,keep]=useState<any>(()=>{
    try{return readList(localStorage.getItem(wishKey()))}catch{return readList(null)}
  })
  const [durable,lasts]=useState(true)
  const [query,search]=useState('')
  const [group,only]=useState('')
  const [crop,choose]=useState<WishCrop>()
  const [review,look]=useState(false)
  const [pending,busy]=useState(false)
  const [error,explain]=useState('')
  // Each try of the same words carries the same ids, so a lost reply never sends a list twice.
  const batch=useRef<{words:string,ids:string[]}>({words:'',ids:[]})
  const set=(f:(l:any)=>any)=>keep((l:any)=>f(l))
  useEffect(()=>{
    try{localStorage.setItem(wishKey(),JSON.stringify(list));lasts(true)}catch{lasts(false)}
  },[list])
  useEffect(()=>{shelf.writing=!!crop||review;return ()=>{shelf.writing=false}},[crop,review])
  useEffect(()=>{explain('')},[list])
  // A new category starts at its first crop, never halfway down.
  const edge=useRef<HTMLDivElement>(null)
  const toList=()=>{
    const bar=document.querySelector('.planningPage .top')?.getBoundingClientRect().height||0
    const y=(edge.current?.getBoundingClientRect().top||0)-bar
    if(y<0)window.scrollBy({top:y,behavior:'instant'})
  }
  const wishOf=(c:WishCrop):Wish=>list.picks[c.key]||{...blankWish(c.kind),...(c.kind==='veg'&&soldAs[c.photoKey]?{unit:soldAs[c.photoKey]}:{})}
  const put=(c:WishCrop,w:Wish)=>set(l=>({...l,picks:{...l.picks,[c.key]:w}}))
  const words=listWords(list,crops)
  const waiting=listWaiting(list,crops)
  const count=wished(list,crops).length
  const send=async()=>{
    if(pending||shelf.sending||!shelf.sendNote)return
    const notes=listNotes(list,crops)
    const all=notes.join('\n\n')
    if(batch.current.words!==all)batch.current={words:all,ids:notes.map(()=>crypto.randomUUID())}
    busy(true);shelf.sending=true;explain('')
    try{
      for(let i=0;i<notes.length;i++)await shelf.sendNote(notes[i],batch.current.ids[i])
      set(l=>({...l,sent:words}))
      batch.current={words:'',ids:[]}
    }catch(e){explain((e as Error).message)}
    finally{busy(false);shelf.sending=false}
  }
  const wanted=query.trim().toLowerCase()
  const match=(s:string)=>s.toLowerCase().includes(wanted)
  const groups=[...new Set(crops.map(c=>c.group))]
  const rows=crops.filter(c=>(!group||group===c.group)&&(!wanted||match(c.food)||c.varieties.some(match)))
  return <div className="calendar planningPage">
    <header className="top"><Brand/><div className="topKeys"><NotesButton/>
      {count>0&&<button className="btn reqKey" onClick={()=>look(true)} aria-label={'My list, '+count+(count===1?' crop':' crops')+(waiting?', not sent yet':', sent')}>
        My list<span className={'badge'+(waiting?'':' isSent')}>{waiting?count:<Check size={13} strokeWidth={3}/>}</span></button>}</div></header>
    <main>
      <h1>What should we grow for you in {harvestYear()}?</h1>
      <Steps at={count?waiting?2:-1:0} done={[...(count?[0]:[]),...(list.sent&&!waiting&&count?[2]:[])]} steps={[
        {name:'Pick'},{name:'Amounts'},
        {name:list.sent&&!waiting&&count?'Sent':'Send',go:count||waiting?()=>look(true):undefined,label:'Send. Review your list'}]}/>
      <div className="planEdge" ref={edge}/>
      <div className="planTools">
        <label className="planSearch"><Search size={19}/><input type="search" enterKeyHint="search" aria-label="Find a crop or variety" placeholder="Find a crop or variety" value={query} onChange={e=>search(e.target.value)}/>
          {query&&<button className="key" aria-label="Clear search" onClick={()=>search('')}><X size={17}/></button>}</label>
        {groups.length>1&&<div className="wishGroups" role="group" aria-label="Category">
          {['',...groups].map(g=><button key={g} aria-pressed={group===g} onClick={e=>{only(g);toList();const row=e.currentTarget.parentElement!;row.scrollTo({left:e.currentTarget.offsetLeft-row.offsetLeft-(row.clientWidth-e.currentTarget.offsetWidth)/2,behavior:reduced()?'auto':'smooth'})}}>{g||'All'}</button>)}
        </div>}
      </div>
      {groups.map(g=>{
        const mine=rows.filter(c=>c.group===g)
        return !!mine.length&&<section key={g} aria-label={g}>
          <h2 className="kitchenGroup">{g}</h2>
          <div className="wishGrid">{mine.map(c=>{
            const w=wishOf(c)
            const found=!!wanted&&!match(c.food)&&c.varieties.find(match)
            const detail=w.on?wishText(w):''
            // A glance at what is inside: up to three varieties, never the crop's own picture again.
            const peek=c.varieties.length>1?[...new Set(c.shots)].filter(id=>id&&id!==c.photo).slice(0,3):[]
            return <div key={c.key} className={'wish'+(w.on?' isOn':'')}>
              <button className="wishPick" aria-pressed={w.on} aria-label={c.food} onClick={()=>put(c,{...w,on:!w.on})}>
                <span className="wishPhoto"><Pic id={c.photo}/><i>{w.on?<Check size={19} strokeWidth={3}/>:<Plus size={19} strokeWidth={2.4}/>}</i></span>
                <b>{c.name}</b>{found&&<small>{found}</small>}
              </button>
              {!!peek.length&&<button className="peek" aria-label={c.varieties.length+' kinds of '+c.food} onClick={()=>choose(c)}>
                {peek.map(id=><i key={id}><Pic id={id}/></i>)}{c.varieties.length>peek.length&&<em>+{c.varieties.length-peek.length}</em>}</button>}
              {w.on&&<button className="wishMore" aria-label={'Months and amount for '+c.food} onClick={()=>choose(c)}>
                <span className="moreWords">{detail||'Add amount'}</span><ChevronRight size={15}/></button>}
            </div>})}</div>
        </section>
      })}
      {!rows.length&&<div className="nothingYet"><Search size={26}/><b>{crops.length?'We don’t list that yet':'Nothing listed yet'}</b>
        {!!crops.length&&!!shelf.sendNote&&<><p>Ask us to grow it.</p><button className="btn" onClick={()=>{
          const ask=query.trim();set(l=>({...l,note:[l.note.trim(),'Could you grow '+ask+'?'].filter(Boolean).join('\n')}));search('');only('');look(true)}}>Ask for “{query.trim()}”</button></>}</div>}
      {!durable&&<p className="notice">Your list is kept for this visit only.</p>}
      <Coach/>
      <p className="foot">{SNAP.farm.name}{mode==='library'?' · Seed library':''}{SNAP.updated?' · Updated '+md2(SNAP.updated):''}</p>
    </main>
    {waiting&&!crop&&!review&&<div className="unsentBar"><span><b>Not sent yet</b>{count?count+(count===1?' crop':' crops')+' on your list':'Your list changed'}</span>
      <button className="btn" onClick={()=>look(true)}>Review &amp; send</button></div>}
    {review&&!crop&&<ListSheet {...{list,crops,set,send,pending,error,waiting}} open={choose} close={()=>look(false)}/>}
    {crop&&<WishSheet crop={crop} wish={wishOf(crop)} change={w=>put(crop,w)} close={()=>choose(undefined)}/>}
  </div>
}

// ---------- the page ----------
function App({ first, durable }: { first: Saved, durable: boolean }) {
  const cards = cardsOf()
  const [data, setData] = useState<Saved>(() => {
    if (first.retaking||first.status==='done'||answered(cards,first)) return first
    const step=firstUnanswered(first)
    return {...first,step,status:'picking'}
  })
  const [view, setView] = useState<'interview' | 'calendar'>(shelf.view || (first.status === 'done' ? 'calendar' : 'interview'))
  const set = (f: (d: Saved) => Saved) => setData(d => f(d))
  React.useLayoutEffect(() => { shelf.data = data; shelf.view=view; if(view==='interview'&&shelf.cal) {shelf.cal.sel=null;shelf.cal.sheet=''}; pulse() }, [data,view])
  useEffect(() => { scrollTo(0,shelf.resumeY||0);shelf.resumeY=0 }, [view])
  const redo = (again=false) => {
    setData(d=>again?retake(d):{...d,retaking:false,step:Math.max(0,firstUnanswered(d)),status:'picking'})
    setView('interview')
  }
  if(!cards.length)return <div className="plain"><Brand/><p>There are no harvests scheduled yet. This page updates automatically.</p><ChangedHarvest data={data} set={set}/><SendPlan data={data} set={set}/></div>
  if (view === 'interview') return <PickList data={data} set={set} done={() => setView('calendar')}/>
  return <><Calendar data={data} set={set} redo={redo} durable={durable}/><Coach/></>
}

function Plain({ text }: { text: string }) {
  return <div className="plain" role="alert"><Mark/><p>{text}</p></div>
}


export function mount(raw,ids) {
 init(raw)
 HAVE = new Set(ids)
 return App
}


export function mergeReceipt(saved:Saved, batch?:Receipt):Saved {
  if(!batch||batch.id===saved.receipt?.id)return saved
  const items=sendItems(saved.requests)
  if(!sameItems(items,batch.items)&&!sameItems(items,saved.receipt?.items||[])){
    return {...saved,conflict:batch}
  }
  return {...saved,requests:fromReceipt(batch),receipt:batch,conflict:undefined}
}
export { extraQuote, unitOf, retake, sendItems, fromReceipt, sameItems, monthTotal, coverage, seasonFigure, plannedQuantity, peakDays }
const shelf:any={}
let pulse=()=>{}
// Prefer a supplied, available photo. Fallbacks always match both crop
// and variety so two crops sharing a cultivar name cannot trade photos.
const shot=(id:string,w:number)=>localPhotos.get(id)||'/photos/'+id+'-'+w+'.jpg'+(photoVersion.get(id)||'')
const keyFor=(crop:string,name:string)=>JSON.stringify([crop.trim().toLowerCase(),name.trim().toLowerCase()])
let photoByLabel=new Map<string,string>()
// The sample shortens supplier labels in make-fixture.cjs. The planner
// removes trademarks and F1, then caps labels at 40 characters. Register
// exact spellings only. A new variety must never inherit a partial match.
const expertiseLabel = 'Expertise Salanova – Hydroponic Green Sweet Crisp'
const supplierPhotos = [
  ['Bok choy','Nabai Spring Pak Choi','v_nabai'],
  ['Kale','Chameleon Kale','v_chameleon'],
  ['Basil','Renee Prospera Active DMR','v_prospera_renee'],
  ['Basil','Doron Prospera Active DMR','v_prospera_doron'],
  ['Blackberries','Ouachita Thornless Blackberry','v_ouachita'],
  ['Blackberries','Prime-Ark Freedom Primocane Blackberry','v_prime_ark_freedom'],
  ['Blackberries','Sweet-Ark Ponca Blackberry','v_sweet_ark_ponca'],
  ['Seasoning peppers','Aji Dulce 1 Pepper Seeds','v_aji_dulce'],
  ['Lettuce',expertiseLabel,'v_salanova_green_sweet_crisp'],
  ['Snap peas','Super Sugar Snap','v_super_sugar_snap'],
  ['Bush beans','Bean Dawson Seed','v_dawson'],
  ['Cucumbers','Katrina Mini Cucumber Seed | Non-Treated | Paramount','v_katrina'],
  ['Cucumbers','Cucumber Snack Seed','v_snack'],
  ['Cucumbers','Deltastar Mini Cucumber','v_deltastar'],
  ['Cucumbers','Cucumber Sweet Success Seed','v_sweet_success'],
  ['Cherry tomatoes','Orange Sparky XSL','v_orange_sparky']
]
// Two supplier photos carry the supplier's name across the picture. A clean photo of the same kind of head stands in.
const lookalike:Record<string,string>={v_nabai:'bok_choy',v_mini_napa_2:'mini_napa'}
export function withPhotos(c:any,ids:string[]){
  const varieties=c.varieties?.map((v:any)=>{
    // The sheet cuts this label in the middle of "Sweet". Only expand
    // the exact crop, published label and corresponding planner photo key.
    // Keep the original sheet intact, even if the photo store is offline.
    const clipped = c.name==='Lettuce' && v.name===expertiseLabel.slice(0,40) &&
      (v.photo==='v_expertise_salanova_hydroponic_green_swee'||v.photo==='v_salanova_green_sweet_crisp')
    const item = clipped ? {...v,name:expertiseLabel} : v
    const own=ids.includes(item.photo)?item.photo:photoByLabel.get(keyFor(c.name,item.name))
    const id=own&&ids.includes(lookalike[own])?lookalike[own]:own
    return id&&id!==item.photo&&ids.includes(id)?{...item,photo:id}:item
  })
  const photo=ids.includes(c.photo)?c.photo:varieties?.find((v:any)=>ids.includes(v.photo))?.photo||''
  return {...c,photo,varieties,category:c.photo}
}
// Only the farm sheet defines products. The index describes files, never stock.
type Size=[number,number]
let nativePhoto:Record<string,Size>={}
let photoVersion=new Map<string,string>()
let localPhotos=new Map<string,string>()
let photoStamp=''
export function useCatalog(catalog:any){
  // A failed index read should not erase a working set of photos. An
  // authoritative empty index, on the other hand, removes old store entries.
  if(!catalog?.photos||typeof catalog.photos!=='object'||Array.isArray(catalog.photos))return
  const dimensions:Record<string,Size>=Object.create(null)
  const revisions=new Map<string,string>()
  const files=new Map<string,string>()
  const valid=(size:any)=>Array.isArray(size)&&size.length===2&&size.every(n=>Number.isSafeInteger(n)&&n>0)
  for(const id of Object.keys(catalog.photos).sort()){
    if(!/^[a-z0-9_]{1,60}$/.test(id))continue
    const sizes=catalog.photos[id]
    if(!valid(sizes?.['640'])||!valid(sizes?.['1280']))continue
    dimensions[id]=sizes['1280']
    const rev=catalog.versions?.[id]
    const tag=[rev?.['640'],rev?.['1280']].filter(s=>typeof s==='string'&&s).join('-')
    if(tag)revisions.set(id,'?v='+encodeURIComponent(tag))
  }
  // A fresh directory can add or retire an approved original even while
  // a calendar is open. The installed list covers a cold start offline.
  const labels=new Map<string,string>()
  for(const [crop,label,id] of supplierPhotos){
    labels.set(keyFor(crop,label),id)
    labels.set(keyFor(crop,label.slice(0,40)),id)
  }
  for(const p of Array.isArray(catalog.bundled)?catalog.bundled:originals){
    if(!p||typeof p.id!=='string'||!/^v_[a-z0-9_]+$/.test(p.id)||
      typeof p.crop!=='string'||typeof p.variety!=='string'||!valid([p.width,p.height]))continue
    if(p.file!=='nabai.jpg'&&p.file!=='originals/'+p.id+'.jpg'&&p.file!=='originals/'+p.id+'.png')continue
    if(p.file==='nabai.jpg'&&p.id!=='v_nabai')continue
    labels.set(keyFor(p.crop,p.variety),p.id)
    if(dimensions[p.id])continue
    dimensions[p.id]=[p.width,p.height]
    const revision=p.revision||p.sha256
    files.set(p.id,'/'+p.file+(revision?'?v='+encodeURIComponent(revision):''))
  }
  // Some suppliers offer one size only. Their file fills in where there is neither a sized nor a bundled photo.
  for(const id of Object.keys(catalog.photos).sort()){
    if(dimensions[id]||!/^[a-z0-9_]{1,60}$/.test(id)||!valid(catalog.photos[id]?.original))continue
    dimensions[id]=catalog.photos[id].original
    const rev=catalog.versions?.[id]?.original
    files.set(id,'/photos/'+id+'-original'+(typeof rev==='string'&&rev?'?v='+encodeURIComponent(rev):''))
  }
  photoByLabel=labels
  nativePhoto=dimensions
  localPhotos=files
  photoVersion=revisions
  photoStamp=JSON.stringify([dimensions,[...files],[...revisions],[...labels]])
}
useCatalog({photos:{}})
export {shot}
export { tapPick, nudge, everyWeek, usualPlan, seasonWords, wishCrop, cropName, listNotes, listWaiting, listWords, readList, unsent, usualWeek, chefName, chefNames, forChef, nameVarieties, initialCalendar, landing, deliveryOpen, choicesOf, choicesDue, alreadyTold, answersIn, withChoices, mixFor, rowById, planFor, fits, readPublished, followSheet }
function runPage(){
const root=createRoot(document.getElementById('root')!)
const statusLine=document.createElement('div')
statusLine.setAttribute('role','status')
statusLine.className='notice'
statusLine.hidden=true
document.body.prepend(statusLine)
let localKey=''
let currentHash=''
let currentRaw:any
let release=0
let closed=false
let durable=true
let stop=()=>{}
let shareChoices=()=>{}
pulse=()=>{
  if(!closed&&shelf.data&&localKey&&durable&&!save(localKey,SNAP,shelf.data)){
    durable=false
    statusLine.hidden=false
    statusLine.textContent='Your choices are kept for this visit only.'
  }
  shareChoices()
}
function display(raw:any,batch?:Receipt){
  if(closed)return
  const hash=JSON.stringify([raw,batch?.id,photoStamp,shelf.notes])
  if(hash===currentHash)return
  currentRaw=raw
  if(raw.planning){
    HAVE=new Set(Object.keys(nativePhoto))
    const crops=raw.planning.catalog.map(wishCrop).sort((a:WishCrop,b:WishCrop)=>a.order-b.order||a.name.localeCompare(b.name))
    init({...raw,planning:{...raw.planning,crops}})
    currentHash=hash
    document.title=SNAP.restaurant.name+' · Season planning'
    // One page for the whole visit: a fresh sheet or a reply redraws it without losing the chef's place.
    root.render(<Planning key="planning"/>)
    return
  }
  const prev=shelf.data
  shelf.resumeY=prev&&shelf.view==='calendar'?window.scrollY:0
  const previousRow=prev&&cardsOf()[prev.step]?.key
  const ids=Object.keys(nativePhoto)
  // Photos are found by the farm's own label first. The chef's wording comes last.
  const prepared={...raw,crops:raw.crops.map((c:any)=>{
    const crop=withPhotos(c,ids)
    return {...crop,varieties:nameVarieties(crop.varieties)}
  })}
  const Page=mount(prepared,ids)
  const stored=prev?{data:prev,durable}:load(localKey,SNAP)
  durable=stored.durable
  const data=chefState(reconcile(mergeReceipt(prev?stored.data as Saved:withChoices(stored.data as Saved,shelf.choices),batch)))
  shelf.opened=data
  if(previousRow){
    const index=cardsOf().findIndex(c=>c.key===previousRow)
    if(index>=0)data.step=index
  }
  currentHash=hash
  document.title=SNAP.restaurant.name+' · '+harvestYear()+' Harvest Calendar'
  root.render(<Page first={data} durable={durable} key={++release}/>)
}
async function boot(){
  const kitchen=await resolveKitchen(location.pathname)
  if(!kitchen){
    root.render(<Plain text="Open the private invitation from the farm on this browser. Tap the kitchen name to remember your short link."/>)
    return
  }
  shelf.kitchen=kitchen
  localKey=kitchen.id
  const {endpoint,credentials}=kitchen
  let version=''
  let submitted=0
  // One write at a time. Each moves the link's version on, so two at once would refuse each other.
  let turn:Promise<any>=Promise.resolve()
  const inTurn=<T,>(write:()=>Promise<T>):Promise<T>=>{
    const next=turn.catch(()=>{}).then(write)
    turn=next
    return next
  }
  // Tell the farm what the finished interview says, a moment after the last change. A failed try waits for the next
  // read of the sheet, and the answers stay on this browser either way.
  let choiceTimer=0
  const toldKey='lrf-chef-told:'+localKey
  let told:string|null=null
  try{told=localStorage.getItem(toldKey)}catch{}
  const tell=(words:string)=>{
    told=words
    try{localStorage.setItem(toldKey,words)}catch{}
  }
  const due=()=>!closed&&!!version&&navigator.onLine&&!SNAP?.planning&&told!==null&&choicesDue(shelf.data,told)
  const sendChoices=async()=>{
    if(!due())return
    const choices=choicesOf(shelf.data)
    const words=answersIn(shelf.data)
    const ac=new AbortController()
    const timer=setTimeout(()=>ac.abort(),15000)
    try{
      const response=await fetch(endpoint+'/batches',{
        method:'POST',credentials,redirect:'error',mode:'same-origin',referrerPolicy:'no-referrer',
        headers:{'content-type':'application/json'},body:JSON.stringify({choices,version}),signal:ac.signal
      }).catch(()=>null)
      const result=response?.ok?await response.json().catch(()=>null):null
      if(!result?.saved||!result.version)return
      submitted++
      version=result.version
      tell(words)
    }finally{clearTimeout(timer)}
  }
  shareChoices=()=>{
    clearTimeout(choiceTimer)
    if(due())choiceTimer=window.setTimeout(()=>{inTurn(sendChoices).catch(()=>{})},1500)
  }
  const submit=(batch:any)=>inTurn(async()=>{
    if(closed||!version)throw Error('Reopen this link to see the latest harvest.')
    const ac=new AbortController()
    const timer=setTimeout(()=>ac.abort(),15000)
    try{
      const response=await fetch(endpoint+'/batches',{
        method:'POST',credentials,redirect:'error',mode:'same-origin',referrerPolicy:'no-referrer',
        headers:{'content-type':'application/json'},body:JSON.stringify({...batch,version}),signal:ac.signal
      }).catch(()=>null)
      if(response?.status===412)throw Error('This link changed. Close Review and refresh before sending again.')
      if(response?.status===410||response?.status===404)throw Error('The link is unavailable. Contact the farm.')
      if(response?.status===429)throw Error('Too many updates today. Copy your plan and contact the farm.')
      if(response?.status===413)throw Error('This plan is too large. Copy it and contact the farm.')
      if(response?.status===400)throw Error('Check the dates and amounts in Review before sending again.')
      const result=response?.ok?await response.json().catch(()=>null):null
      if(!result?.version||result.batch?.id!==batch.id||!sameItems(batch.items,result.batch.items)){
        throw Error('Could not confirm delivery. Close Review and refresh to check your plan.')
      }
      submitted++
      version=result.version
      currentHash=JSON.stringify([currentRaw,result.batch.id,photoStamp,shelf.notes])
      return result.batch
    }finally{clearTimeout(timer)}
  })
  const sendNote=(note:string,id:string)=>inTurn(()=>post(note,id,true))
  const post=async(note:string,id:string,again:boolean):Promise<Note[]>=>{
    if(closed||!version)throw Error('Reopen this link to check the latest sheet.')
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),15000)
    try{
      const response=await fetch(endpoint+'/batches',{
        method:'POST',credentials,redirect:'error',mode:'same-origin',referrerPolicy:'no-referrer',
        headers:{'content-type':'application/json'},body:JSON.stringify({note,id,version}),signal:controller.signal
      }).catch(()=>null)
      if(response?.status===412){
        // A planning list holds no harvest, so a sheet the farm republished meanwhile does not change what it says.
        const latest=again&&SNAP?.planning?await fetch(endpoint,{cache:'no-store',mode:'same-origin',credentials,redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal})
          .then(r=>r.ok?r.json():null).catch(()=>null):null
        if(latest?.version&&latest.sheet?.planning){version=latest.version;return post(note,id,false)}
        throw Error('The sheet changed. Copy your note and reopen the link before sending.')
      }
      if(response?.status===429)throw Error('Daily note limit reached. Try again tomorrow.')
      const result=response?.ok?await response.json().catch(()=>null):null
      if(!result?.version||!result.notes?.some((n:Note)=>n.id===id&&n.side==='chef'&&n.text===note))throw Error('Delivery unconfirmed. Retry this note or check Notes.')
      submitted++
      version=result.version
      shelf.notes=result.notes
      return result.notes
    }finally{clearTimeout(timer)}
  }
  const idle=()=>!shelf.addressOpen&&!shelf.writing&&!shelf.sending&&!shelf.help&&!shelf.monthEditing&&!shelf.cal?.sheet&&!document.activeElement?.matches('input,textarea')
  const state=(value:'gone'|'offline'|'ok')=>{
    if(value==='gone'){
      closed=true
      stop()
      statusLine.hidden=true
      root.render(<Plain text="This link is no longer available. Ask the farm for a new link."/>)
    }else if(value==='offline'){
      if(!currentHash)root.render(<Plain text="Waiting for the harvest. This link will try again automatically."/>)
      else {
        statusLine.hidden=false
        statusLine.textContent='Showing the last harvest. Waiting for an update.'
      }
    }else if(durable)statusLine.hidden=true
  }
  if(!navigator.onLine)state('offline')
  stop=followSheet(idle,(body,catalog)=>{
    const next=readPublished(body,SNAP)
    if(!next)throw Error()
    useCatalog(catalog)
    version=typeof body.version==='string'?body.version:''
    shelf.send=version?submit:undefined
    shelf.notes=body.notes||[]
    shelf.choices=Array.isArray(body.choices)?body.choices:null
    shelf.ordersEnabled=body.ordersEnabled===true&&!endpoint.startsWith('/f/')
    shelf.sendNote=version&&Array.isArray(body.notes)?sendNote:undefined
    shelf.address=kitchen.address(next.restaurant.name)
    display(next,body.batch)
    const opened=shelf.data||shelf.opened
    if(told===null&&opened)tell(alreadyTold(opened,shelf.choices))
    shareChoices()
  },endpoint,state,()=>submitted,credentials)
}
boot().catch(()=>root.render(<Plain text="The calendar could not load. Reopen your link to try again."/>))
}
if(typeof document!=='undefined')runPage()
