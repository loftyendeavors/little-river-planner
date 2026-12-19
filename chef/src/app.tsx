import { refreshSheet, followSheet } from './harvest'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CalendarDays, Check, CircleAlert, Leaf, Sprout, Search, SlidersHorizontal, ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Copy, Heart, ShoppingBasket, MessageCircle, MessageSquareText, Repeat2, Pencil, X } from 'lucide-react'
import type { Answer, Req as StoredRequest, Saved as StoredData } from './store'
type Req = StoredRequest & {variant?:string,more?:More,section?:Row['kind'],product?:string,unit?:string}
type Saved = Omit<StoredData,'requests'> & {requests:Req[],changes?:string[],calendar?:{kind:Row['kind'],mode:ViewMode,month:string}}

// ---------- the snapshot, made into rows ----------
type Variety = { id: string, name: string, photo: string, price?: number, plan?: number[], weeks?:number[] }
type Row = { id: string, name: string, unit: string, price: number, kind: 'veg' | 'micro', photo: string, min: number, weekly: number[], varieties: Variety[], countWord?: [string, string] }
type Card = { key: string, section: 'veg' | 'micro', row: Row }

let SNAP: any
let ROWS: Row[] = []
let MIXES: Row[] = []
let HAVE = new Set<string>()
const ICON = {veg:Leaf, micro:Sprout}
const SECTION = { veg: 'Crops', micro: 'Microgreens' }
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
  ['Leafy greens', ['bok_choy','cabbage','kale','lettuce']],
  ['Herbs', ['basil','parsley']],
  ['Roots & bulbs', ['carrots','fennel','kohlrabi','onions','potatoes','radishes','turnips']],
  ['Summer vegetables', ['asian_eggplant','bush_beans','cucumbers','peppers','seasoning_peppers']],
  ['Tomatoes', ['tomatoes','field_tomatoes','cherry_tomatoes','grape_tomatoes']],
  ['Berries', ['blackberries','raspberries']]
] as const
const kitchenOrder = new Map<string,{label:string,order:number}>(kitchen.flatMap(([label,ids],i)=>ids.map((id,j)=>[id,{label,order:i*100+j}] as const)))
const groupOf = (r:Row)=>r.kind==='micro'?'Microgreens':kitchenOrder.get(r.id)?.label || kitchenOrder.get((r as any).category||r.photo)?.label || 'Other crops'
const orderOf = (r:Row)=>kitchenOrder.get(r.id)?.order ?? kitchenOrder.get((r as any).category||r.photo)?.order ?? 10000
function GroupName({rows,index}:{rows:Row[],index:number}){
  const r=rows[index]
  if(r.kind==='micro'||(index>0&&groupOf(rows[index-1])===groupOf(r)))return null
  return <h2 className="kitchenGroup">{groupOf(r)}</h2>
}

function init(raw: any) {
  SNAP = raw
  const allows=(kind:string)=>!raw.kinds?.length||raw.kinds.includes(kind)
  ROWS = (allows('veg') && raw.crops || []).filter((r:any)=>r.kind==='veg').map((c: any) => ({ ...c, min: c.min || 0, varieties: c.varieties || [] }))
    .sort((a: Row, b: Row) => orderOf(a)-orderOf(b) || a.name.localeCompare(b.name))
  MIXES = (allows('micro') && raw.trays?.mixes || []).map((m: any) => ({ id: m.id, name: m.name, unit: 'tray', price: m.price, kind: 'micro', photo: m.photo, min: 1, weekly: m.weekly, varieties: [] }))
}
function Preference({data,r}:{data:Saved,r:Row}){
  if(data.picks[r.id]==='maybe')return <span className="maybeMark">Maybe</span>
  if(data.picks[r.id]==='no')return <span className="maybeMark">Passed</span>
  return null
}
const answered = (cards:Card[],data:Saved) => cards.every(c=>['yes','no','maybe','later'].includes(data.picks[c.key]))
const offered = (): ('veg' | 'micro')[] => (['veg', 'micro'] as const).filter(k => k === 'micro' ? MIXES.length > 0 : ROWS.some(r => r.kind === k))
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
const md = (i: number) => { const [, m, d] = SNAP.mondays[i].split('-'); return MON[+m - 1] + ' ' + +d }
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
const money = (n: number) => '$' + n.toFixed(2)
const UNIT: Record<string, [string, string]> = { lb: ['lb', 'lb'], head: ['head', 'heads'], bunch: ['bunch', 'bunches'], stem: ['stem', 'stems'], each: ['each', 'each'], pint: ['pint', 'pints'], oz: ['oz', 'oz'], tray: ['tray', 'trays'] }
const COUNTS:Record<string,[string,string]>={bok_choy:['head','heads'],fennel:['bulb','bulbs'],field_tomatoes:['tomato','tomatoes']}
const unitOf = (r: Row, n: number) => (r.countWord || (r.unit==='each'&&COUNTS[r.id]) || UNIT[r.unit] || [r.unit, r.unit])[n === 1 ? 0 : 1]
const priceOf = (r: Row) => r.unit === 'each' ? money(r.price) + ' each' : money(r.price) + '/' + (UNIT[r.unit] || [r.unit])[0]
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

// ---------- photos (only from the store; none means a plain tile) ----------
// Source margins measured once from the approved files, in 1280px coordinates.
const margins: Record<string, [number,number]> = {"v_always_sunny_gold":[217,207],"v_red_long_of_tropea":[200,230],"v_prospera_renee":[197,197],"v_prairie_sun":[195,239],"v_viviana_pink":[209,209],"v_stox_deep_rose":[26,161],"v_cannes_mix_ii_iii":[199,256],"v_hakurei":[195,195],"v_coco_mix":[163,163],"v_sunpeach":[226,274],"v_evening_star":[0,59],"v_joan_j":[139,158],"v_kardinata":[182,182],"v_mellow_star":[334,249],"v_amalfi":[0,47],"daucus":[186,211],"v_birthday_party_mix":[209,209],"v_gold_star":[32,0],"v_blushella":[196,158],"v_double_frappe_apricot_2":[70,166],"v_contessa":[148,148],"v_purple_kisses":[180,180],"v_glow_stix_sunrise_mix":[118,118],"v_sweet_ark_ponca":[94,0],"v_vincent_s_fresh":[18,0],"v_prime_ark_freedom":[136,136],"v_stox_silver":[182,182],"v_samurai_252":[56,0],"v_stox_rose_pink":[230,172],"v_white_button":[144,144],"v_deco_jaune":[0,36],"v_noblessa":[156,198],"v_honeysnax":[206,180],"v_rose":[202,202],"v_mocha":[46,0],"v_solo_white":[144,210],"v_attracta":[188,188]}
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
  return <div className="brand"><Mark/><b>{SNAP.farm.name || 'The farm'}</b><span className="who">{SNAP.restaurant.name}</span></div>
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
  positions.push(100)
  return positions
}
function HarvestScale({weekly,compact=false}:{weekly:number[],compact?:boolean}){
  const months=useMemo(monthsOf,[])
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
        <span>{(compact||months.length>10)&&i%2!==0?'':MON[m]}</span>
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
    const complete = missing<0 && (!answer || index===cards.length-1)
    const next = missing>=0 ? missing : index+1
    set(d=>({...d,picks,step:complete?0:next,status:complete?'done':'picking'}))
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
  const basis=unit==='each'?'each':'per '+(UNIT[unit] || [unit])[0]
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
      <button className="browseKey" onClick={()=>{set(d=>({...d,status:'done'}));done()}}>Browse harvest<ArrowRight size={16}/></button>
    </header>
    <main className={'card ask' + (!picture ? ' typeCard' : '') + (items.length > 4 ? ' manyTiles' : '')} aria-labelledby="cardName">
      <div className="askBar">
        {index===0?<span className="firstChoice">Crop choices</span>:<button className="quiet" onClick={back}><ChevronLeft size={16}/>Back</button>}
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

function Season({ rows, open, toggle, data, heart, ask }: any) {
  return <><div className="seasonLabels" aria-hidden="true"><span>Crop</span><span>Harvest dates</span><span>Weekly maximum</span><span>Price</span><span/></div>{rows.map((r: Row,index:number) => {
    const weekly=harvest(r)
    const rs=runs(weekly)
    const many = r.varieties.length > 1
    const isOpen = open === r.id && many
    return <React.Fragment key={r.id}><GroupName rows={rows} index={index}/><section data-row={r.id} className={'row season' + (isOpen ? ' open' : '')}>
      <RowHead r={r} many={many} isOpen={isOpen} toggle={toggle} data={data} sub={r.kind==='micro'?'Microgreens':many ? r.varieties.length + ' varieties'+(mixFor(r)?' + mix':'') : r.varieties[0]?.name || ''}>
        <span className="dates">
          {rs.map(([a,b],k)=><span className="runLabel" key={a}>{!!k&&<small>Returns </small>}{span(a,b)}</span>)}
          <HarvestScale weekly={weekly} compact/>
        </span>
        <span className="figs">
          <span className="upto"><span className="mob">Up to </span><b className="nowrap">{quantity(r,peak(r))}</b><small className="mob"> per week</small></span>
          <span className="cost"><b className="nowrap">{money(r.price)}</b><small>{r.unit === 'each' ? ' each' : '/' + (UNIT[r.unit] || [r.unit])[0]}</small></span>
        </span>
      </RowHead>
      <button className="requestLink" onClick={()=>ask(r)} aria-label={'Plan '+r.name}>Plan<ChevronRight size={16}/></button>
      {isOpen && <VarietyList r={r} data={data} heart={heart} ask={ask}/>}
    </section></React.Fragment>
  })}</>
}

function RequestSummary({r,requests}:{r:Row,requests:Req[]}) {
  const entries=requests.filter(q=>q.row===r.id&&q.state!=='withdrawn')
  if(!entries.length)return null
  const first=entries[0]
  const variant=variantFor(r,first.variant)
  const count=new Set(entries.flatMap(q=>q.weeks)).size
  return <small className="asked">
    {entries.length>1?
      'Your requests · '+count+(count===1?' week':' weeks'):
      <>{variant&&variant.name+' · '}{first.amount?quantity(r,first.amount)+(count>1?' / week':''):'Skip'} · <span>{weeksText(first.weeks)}</span></>}
  </small>
}
function RowHead({ r, many, isOpen, toggle, data, sub, children }: any) {
  const inner = <>
    <span className="thumb"><Pic id={r.photo}/></span>
    <span className="name"><b>{r.name}<Preference r={r} data={data}/></b>
      {sub && <small>{sub}</small>}
      <RequestSummary r={r} requests={data.requests}/>
    </span>
    {children}
  </>
  if (!many) return <div className="head">{inner}<span className="chev" aria-hidden="true"/></div>
  return <button className="head" aria-expanded={isOpen} aria-label={r.name + ', ' + r.varieties.length + ' varieties'} onClick={() => toggle(r.id)}>{inner}<span className="chev"><ChevronDown size={18}/></span></button>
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
    <p className="fine">These varieties share the available amount each week.</p>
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
  const valid=/^(?:\d+\.?\d*|\.\d+)$/.test(value.trim().replace(',','.'))&&Number.isFinite(n)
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
  return <Sheet title={'Repeat '+quantity(r,n)} desc={name+' · Including '+md(i)} photo={v?.photo||r.photo} close={close}>
    <p className="fine">Pick more dates for the same amount. Existing requests stay as they are.</p>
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
function weekField(r:Row,v:Variety|undefined,i:number,t:FillTools,showSupply:boolean){
  const {draft,change,requests,commit,peakOnly,repeat,apply,report,hold}=t
  const variant=v?.id||''
  const key=r.id+'/'+variant+'/'+i
  const active=draft?.key===key
  const name=v?.name||foodName(r)
  const place=!v&&r.varieties.length>1?name+' · Farm’s choice':name
  const {amount,booked,total,inSeason,left,max,skipped,locked}=weeklyQuote(r,v,i,requests)
  const editable=inSeason&&!locked&&(!peakOnly||r.weekly[i]===peak(r))
  const initial=amount?fig(amount):''
  const value=active?draft.value:initial
  const {n,min,error}=amountCheck(r,value)
  const full=max<min
  const over=!!value&&!error&&n>max
  const ok=editable&&!!value&&!error&&!over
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
    const more={...context,desired:over?n:undefined}
    const note:Req={id:existing?.id||'question'+Date.now(),row:'',weeks:[],amount:0,state:'draft',more,
      text:moreText(r,variant,[i],more.desired)}
    if(!existing||(existing.state==='draft'&&existing.more?.desired!==more.desired)){
      apply(existing?requests.map(q=>q===existing?note:q):[...requests,note],'Question added · '+md(i))
    }
    dismiss()
  }
  const repeatable=active&&ok&&repeatDates(r,v,i,n,requests,peakOnly).some(m=>m.eligible.length)
  const start=()=>{if(!active)change({key,value:initial})}
  const fieldUnit=unitOf(r,Number(value.replace(',','.'))||2)
  const prior=booked>0&&!amount&&!active
  const showUnit=prior||!!value||((active||!showSupply)&&!full&&!skipped)
  const size=String(Math.max(1,Math.min(4,value.length)))+'ch'
  const cell=<label key={i} htmlFor={editable?inputId:undefined}
    className={'dateCell'+(!editable?' isOff':'')+(active?' writing':'')+(amount||booked?' filled':'')+(over||error?' over':'')}>
    <span className="dayName">{md(i)}</span>
    {showSupply&&<span className="amountOpen" aria-label={editable?quantity(r,left)+' available':'Unavailable'}>
      {editable||total?<Amount r={r} n={left}/>: '–'}
    </span>}
    {editable?<span className={'amountField'+(!active&&!value&&!prior&&!full&&!skipped?' unset':'')+(prior?' previous':'')} style={{'--num':size} as React.CSSProperties}>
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
          else if(error||over){report(name+' · '+md(i)+' · '+(error||'Above availability.')+' Amount unchanged.');change(null)}
          else change(null)
        }}/>
      {showUnit&&<small>{prior?'saved':fieldUnit}</small>}
    </span>:<span className="amountField">{amount+booked?<Amount r={r} n={amount+booked}/>:locked?'Skip':'–'}</span>}
  </label>
  const detail=active&&editable?<div key={key} className="fieldActions monthlyAction" role="group" aria-label={place+' · '+md(i)}
    onMouseDown={e=>{if((e.target as HTMLElement).closest('button'))e.preventDefault()}}>
    <div id="weekFeedback" aria-live="polite">
      <strong>{place} · {md(i)}</strong>
      <span className={error||over?'inlineError':''}>
        {error||(full?'Fully requested. You can ask for more.':over?'Up to '+quantity(r,max)+' available. Extra supply needs confirmation.':
          'Up to '+quantity(r,max)+(amount?' including yours':' available')+(ok?' · '+money(n*r.price)+' estimated':''))}
      </span>
      {booked>0&&<span>{quantity(r,booked)} previously requested. Enter only the additional amount.</span>}
    </div>
    <div className="fieldKeys">
      {amount||skipped?<button className="textAction removeDate" onClick={remove}>Remove</button>:null}
      {repeatable&&<button className="textAction repeatDate" onClick={()=>{hold.current=true;(document.activeElement as HTMLElement)?.blur();hold.current=false;repeat({r,v,i,n,peakOnly,key})}}><Repeat2 size={16}/>Repeat</button>}
      {(over||full)&&!error&&!amount&&!skipped&&<button className="textAction" onClick={dismiss}>Cancel</button>}
      {(over||full)&&!error?<button className="btn main" onClick={ask}>
        {existing&&(existing.state==='sent'||existing.more?.desired===(over?n:undefined))?'Done':over?'Ask for '+quantity(r,n)+(amount?' total':''):'Ask for more'}
      </button>:<button className="btn main" onClick={()=>{dismiss();if(ok)save()}}>{ok?'Done':'Cancel'}</button>}
    </div>
  </div>:null
  return {cell,detail}
}

function WeekBand({r,v,tools}: {r:Row,v?:Variety,tools:FillTools}){
  const fields=tools.month.weeks.map(i=>weekField(r,v,i,tools,!v))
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
function MonthGrid({rows,month,data,heart,review,jump,commit,apply,report,peakOnly}:any){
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
      <span className="monthRate">{priceOf(r)}</span>
    </>
    return <React.Fragment key={r.id}><GroupName rows={rows} index={index}/><section className={'row month'+(selected?' requested':'')+(month.weeks.length===5?' fiveDays':'')} style={{'--weeks':month.weeks.length} as any}>
      <div className="monthLine" data-spot={r.id} data-row={r.id}>
        <div className="monthCrop">
          {hidden>0?<button className="head" aria-label={r.name+', '+count+' in '+MONTH[month.m]} aria-expanded={open}
            onClick={()=>expand(prev=>open?prev.filter(id=>id!==r.id):[...prev,r.id])}>{heading}</button>:<div className="head">{heading}</div>}
        </div>
        <WeekBand r={r} tools={tools}/>
      </div>
      {notes.map(q=><button className="supplyNote" key={q.id} onClick={review}>
        <MessageCircle size={16}/><span><b>Question</b> · {q.more?.desired?quantity(r,q.more.desired)+' of ':''}{variantFor(r,q.more?.variant)?.name||r.name} · {weeksText(q.more!.weeks.filter(i=>month.weeks.includes(i)))}</span>
        <ChevronRight size={16}/>
      </button>)}
      {!!visible.length&&<div className="varWeekList">
        <p className="sharedNote">{hasMix?'Mix combines at least two varieties. All rows share the available amount.':'All varieties share the available amount.'}</p>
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
type More = {row:string,variant:string,weeks:number[],desired?:number}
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

function Sheet({ title, close, children, photo, desc, compact }: any) {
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
      <div className="sheetHead">{photo && <span className="thumb"><Pic id={photo} eager/></span>}<span className="qName"><h2>{title}</h2>{desc&&<small>{desc}</small>}</span><button className="key" aria-label="Close" onClick={close}><X size={18}/></button></div>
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
      questions.push(m&&crop&&m.weeks.length?{...q,text:moreText(crop,m.variant,m.weeks,m.desired)}:q)
      continue
    }
    const r=rowById(q.row)
    if(!r)continue
    const v=variantFor(r,q.variant)
    const key=r.id+'/'+variantOf(q)
    if(!map.has(key))map.set(key,{r,v,key,title:titleFor(r,q)+(!v&&r.varieties.length>1?' · Farm’s choice':''),ids:[],amounts:new Map(),cost:0,lines:[]})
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
  return <div className="planFoot">
    {state==='manual'&&<><p className="fine">Select the plan and use your device’s Copy command.</p>
      <textarea ref={field} aria-label="Plan text" className="copyField" readOnly value={text} rows={5} onClick={e=>e.currentTarget.select()}/></>}
    <div className="copyActions">
      <button className="btn main wide" onClick={copy}>{state==='copied'?<Check size={18}/>:<Copy size={17}/>}{state==='copied'?'Plan copied':'Copy plan'}</button>
      {phone&&<a className="btn" href={'sms:'+(phone.length===10?'+1':'')+phone+'?&body='+encodeURIComponent(text)}>Open Messages</a>}
    </div>
    <small role="status">{state==='copied'?'Ready to paste into a message.':'Your plan is saved on this device only.'}</small>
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
    {!!plan.count&&<CopyPlan text={planText(plan)}/>}
  </Sheet>
}
function Choices({data,set,close,resume}:any){
  const cards=cardsOf()
  const missing=firstUnanswered(data)
  return <Sheet title="My choices" close={close}>
    <p className="fine">“No thanks” hides a crop unless you’ve requested it. “Maybe” keeps it in view.</p>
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
      <textarea rows={4} value={text} onChange={e => setText(e.target.value)} placeholder="A crop, a variety, when you’d use it"/></label>
    <p className="fine">Suggestions are separate from the planned harvest.</p>
    <button className="btn main wide" disabled={!text.trim()} onClick={add}>Add to plan</button>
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
            <span><b>{v?v.name+' · '+r.name:foodName(r)}</b><small>{priceOf(r)} · {weeksText(dates)}</small></span>
            <ChevronRight size={18}/>
          </button>
        </React.Fragment>
      })}
      {!hits.length&&<p className="noResults">No match in the harvest plan.</p>}
      {!!term.trim()&&<button className="quiet" onClick={()=>suggest(term)}><MessageSquareText size={17}/>Suggest a new variety</button>}
    </div>
  </Sheet>
}

type ViewMode='Month'|'Season'|'Peak'
function initialCalendar(data:Saved){
  const kinds=offered()
  const old=(data as any).calendar||{}
  const kind=kinds.includes(old.kind)?old.kind:kinds[0]
  const months=monthsOf()
  const start=months.findIndex(m=>rowsOf(kind).some(r=>data.picks[r.id]!=='no'&&m.weeks.some(i=>harvest(r)[i])))
  const other=months.findIndex(m=>rowsOf(kind).some(r=>m.weeks.some(i=>harvest(r)[i])))
  const mi=months.findIndex(m=>m.y+'-'+m.m===old.month)
  return {kind,mi:mi>=0?mi:start>=0?start:Math.max(0,other),mode:old.mode==='Season'||old.mode==='Peak'?old.mode:'Month'}
}
function Calendar({ data, set, redo, durable }: { data: Saved, set: (f: (d: Saved) => Saved) => void, redo: () => void, durable: boolean }) {
  const kinds=offered()
  const months=useMemo(monthsOf,[])
  const start=initialCalendar(data)
  const [mode,setMode]=useState<ViewMode>(start.mode)
  const [kind,setKind]=useState<Row['kind']>(start.kind)
  const [mi,setMi]=useState(start.mi)
  const [open,setOpen]=useState('')
  const [monthAway,setMonthAway]=useState(false)
  const [sheet,setSheet]=useState<''|'review'|'suggest'|'choices'|'find'>('')
  const [suggestion,prefill]=useState('')
  const [jump,pointAt]=useState<{spot:string,i?:number}|null>(null)
  const [showPassed,setShowPassed]=useState(false)
  const [receipt,notice]=useState<{message:string,warning?:boolean,before?:Req[],after?:Req[]}|null>(null)
  const month=months[mi]
  const season=mode==='Season'
  const peakOnly=mode==='Peak'
  const passed=(r:Row)=>data.picks[r.id]==='no'&&!data.requests.some(q=>(q.row===r.id||q.more?.row===r.id)&&q.state!=='withdrawn')
  const fitsMonth=(r:Row,m:Month,peaks:boolean)=>peaks?peakWeeks(r,m).length>0:m.weeks.some(i=>harvest(r)[i]||shown(r,i,data.requests))
  const all=rowsOf(kind)
  const base=season?all:all.filter(r=>fitsMonth(r,month,peakOnly))
  const rows=base.filter(r=>showPassed||!passed(r))
  const counts=season?[]:months.map(m=>all.filter(r=>(showPassed||!passed(r))&&fitsMonth(r,m,peakOnly)).length)
  const hiddenCount=base.filter(passed).length
  const plan=planFor(data.requests)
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
    shelf.cal={mode,kind,mi,open,sheet,showPassed}
    pulse()
  },[mode,kind,mi,open,sheet,showPassed])
  useEffect(()=>{
    set(d=>({...d,calendar:{kind,mode,month:month.y+'-'+month.m}}))
  },[kind,mode,mi])
  const navigate=(next:ViewMode,k:Row['kind']=kind,index=mi)=>{
    if(next!=='Season'&&(next!==mode||k!==kind)){
      const visible=(m:Month)=>rowsOf(k).some(r=>(showPassed||!passed(r))&&fitsMonth(r,m,next==='Peak'))
      if(!visible(months[index])){
        const match=months.findIndex(visible)
        if(match>=0)index=match
      }
    }
    setMode(next);setKind(k);setMi(index);setOpen('');pointAt(null);notice(null)
    setMonthAway(false)
  }
  const locate=({r,v,dates,here,i}:any)=>{
    const chosen=here?mi:months.findIndex(m=>m.weeks.includes(i??dates[0]))
    if(chosen<0)return
    close();setOpen('');setKind(r.kind)
    if(passed(r))setShowPassed(true)
    setMode('Month');setMi(chosen)
    pointAt({spot:r.id+(v&&(r.varieties.length>1||i!=null)?'/'+v.id:''),i})
  }
  const ask=(r:Row,v?:Variety)=>{
    const dates=v?weeksFor(r,v):harvest(r).flatMap((n,i)=>n?[i]:[])
    if(dates.length)locate({r,v,dates,here:dates.some(i=>month.weeks.includes(i))})
  }
  const toggle=(id:string)=>setOpen(o=>o===id?'':id)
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
    apply([...other,next],name+' · '+quantity(row,input.amount)+(input.weeks.length>1?' per week':'')+' · '+when)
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
        <button className="findKey" onClick={()=>changeSheet('find')} aria-label="Find a crop or variety"><Search size={20}/><span className="wideOnly">Find a crop</span></button>
        <button className="btn reqKey" onClick={()=>changeSheet('review')} aria-label={'Review plan'+(plan.count?', '+plan.count+(plan.count===1?' item':' items'):'')}>
          <ShoppingBasket size={17}/>Review{plan.count>0&&<span className="badge">{plan.count}</span>}
        </button>
      </span>
    </header>
    <Notice durable={durable}/>
    {!!data.changes?.length&&<button className="changedAlert" onClick={()=>changeSheet('review')}>Harvest changed · Review {data.changes.length} {data.changes.length===1?'date':'dates'}<ChevronRight size={16}/></button>}
    <div className="calendarBar">
      <h1>{season?year+' harvest':MONTH[month.m]+' '+month.y}</h1>
      <div className="calMode" role="group" aria-label="Calendar view">
        <button aria-pressed={!season} onClick={()=>navigate('Month')}>Month</button>
        <button aria-pressed={season} onClick={()=>navigate('Season')}>Season</button>
      </div>
    </div>
    <div className="cropModes" role="group" aria-label="Show">
      {kinds.map(k=><button className="categoryKey" key={k} aria-pressed={kind===k} onClick={()=>navigate(mode,k)}>
        {React.createElement(ICON[k],{size:17,"aria-hidden":true})}{SECTION[k]}</button>)}
      {!season&&<button className="peakToggle" aria-pressed={peakOnly} aria-label="Peak dates only" onClick={()=>navigate(peakOnly?'Month':'Peak')}>
        <span>{peakOnly&&<Check size={13}/>}</span>At peak</button>}
      {season&&<button className="choicesKey" onClick={()=>changeSheet('choices')}><SlidersHorizontal size={16}/>My choices</button>}
    </div>
    {!season&&<SeasonStrip months={months} mi={mi} onVisibility={setMonthAway} counts={counts} kind={kind} mode={mode} onPick={(i:number)=>navigate(mode,kind,i)}/>}
    <div className={'list card'+(season?' seasonList':' monthList')}>
      {!season&&<div className="calendarKey">
        <div className="monthKey" aria-label="Date colors"><span><i/>Available</span><span><Pencil size={13}/>Your request</span></div>
        {monthAway?<button className="choicesKey" aria-label={'Change month, currently '+MONTH[month.m]} onClick={showMonths}><CalendarDays size={16}/>{MON[month.m]}</button>:
          <button className="choicesKey" onClick={()=>changeSheet('choices')}><SlidersHorizontal size={16}/>My choices</button>}
      </div>}
      {!season&&<Suggestions kind={kind} requests={data.requests} review={()=>changeSheet('review')}/>}
      {!rows.length&&<p className="emptyList">{hiddenCount?'You passed on these crops.':peakOnly?'No peak harvests this month.':'No harvests in this month.'}</p>}
      {!!rows.length&&(season?<Season rows={rows} open={open} toggle={toggle} data={data} heart={heart} ask={ask}/>:
        <MonthGrid key={kind+'-'+mi+'-'+mode} {...{commit,apply,report,jump,rows,month,data,heart,peakOnly}} review={()=>changeSheet('review')}/>)}
      {hiddenCount>0&&<button className="quiet passed" onClick={()=>setShowPassed(!showPassed)}>{showPassed?'Hide passed items':'Show '+hiddenCount+(hiddenCount===1?' item':' items')+' you passed on'}</button>}
    </div>
    <div className="bottomActions">
      <button className="quiet" onClick={()=>suggest('')}><MessageSquareText size={17}/>Suggest a new variety</button>
    </div>
    <p className="foot">{SNAP.farm.name} · {year} plan{SNAP.updated?' · Updated '+md2(SNAP.updated):''}</p>
    {!sheet&&feedback}
    {sheet==='review'&&<Review {...{data,set,close,remove,feedback}} editWeek={(g:PlanLine,i:number)=>locate({r:g.r,v:g.v,i})} find={()=>changeSheet('find')}/>}
    {sheet==='choices'&&<Choices {...{data,set,close}} resume={redo}/>}
    {sheet==='find'&&<Finder month={month} close={close} go={locate} suggest={suggest}/>}
    {sheet==='suggest'&&<Suggest initial={suggestion} kind={kind} set={set} close={()=>{close();notice({message:'Suggestion added to your plan'})}} cancel={close}/>}
  </div>
}

const md2 = (iso: string) => MON[+iso.slice(5, 7) - 1] + ' ' + +iso.slice(8, 10)

// ---------- the page ----------
function App({ first, durable }: { first: Saved, durable: boolean }) {
  const cards = cardsOf()
  const [data, setData] = useState<Saved>(() => {
    if (first.status==='done'||answered(cards,first)) return first
    const step=firstUnanswered(first)
    return {...first,step,status:'picking'}
  })
  const [,refresh]=useState(0)
  useEffect(()=>shelf.linked?undefined:followSheet(()=>!shelf.monthEditing&&!shelf.cal?.sheet&&!shelf.cal?.sel,raw=>{
    const next=refreshSheet(SNAP,raw,shelf.data.requests)
    if(!next)return
    init(next)
    refresh(version=>version+1)
  }),[])
  const [view, setView] = useState<'interview' | 'calendar'>(shelf.view || (first.status === 'done' ? 'calendar' : 'interview'))
  const set = (f: (d: Saved) => Saved) => setData(d => f(d))
  React.useLayoutEffect(() => { shelf.data = data; shelf.view=view; if(view==='interview'&&shelf.cal) {shelf.cal.sel=null;shelf.cal.sheet=''}; pulse() }, [data,view])
  useEffect(() => { scrollTo(0, 0) }, [view])
  const redo = () => { setData(d => ({ ...d, step: Math.max(0,firstUnanswered(d)), status: 'picking' })); setView('interview') }
  if(!cards.length)return <div className="plain"><Brand/><p>There are no harvests scheduled yet. This page updates automatically.</p><ChangedHarvest data={data} set={set}/></div>
  if (view === 'interview') return <Interview data={data} set={set} done={() => setView('calendar')}/>
  return <Calendar data={data} set={set} redo={redo} durable={durable}/>
}

function Plain({ text }: { text: string }) {
  return <div className="plain" role="alert"><Mark/><p>{text}</p></div>
}


export function mount(raw,ids) {
 init(raw)
 HAVE = new Set(ids)
 return App
}

import { load, save } from './store'
import { readPublished } from './harvest'

const shelf:any={linked:true}
const shot=(id:string,w:number)=>'/photos/'+id+'-'+w+'.jpg'
const nativePhoto:Record<string,[number,number]>={}
const root=createRoot(document.getElementById('root')!)
const statusLine=document.createElement('div')
statusLine.setAttribute('role','status')
statusLine.className='notice'
statusLine.hidden=true
document.body.prepend(statusLine)
let localKey=''
let currentHash=''
let release=0
let closed=false
let durable=true
let stop=()=>{}
function pulse(){
  if(!closed&&shelf.data&&localKey&&durable&&!save(localKey,SNAP,shelf.data)){
    durable=false
    statusLine.hidden=false
    statusLine.textContent='Your choices are kept for this visit only.'
  }
}
function display(raw:any){
  if(closed)return
  const hash=JSON.stringify(raw)
  if(hash===currentHash)return
  const prev=shelf.data
  const previousRow=prev&&cardsOf()[prev.step]?.key
  const ids=Object.keys(nativePhoto)
  const prepared={...raw,crops:raw.crops.map((c:any)=>{
    const photo=ids.includes(c.photo)?c.photo:c.varieties?.find((v:any)=>ids.includes(v.photo))?.photo||''
    return {...c,photo,category:c.photo}
  })}
  const Page=mount(prepared,ids)
  const stored=prev?{data:prev,durable}:load(localKey,SNAP)
  durable=stored.durable
  const data=chefState(reconcile(stored.data as Saved))
  if(previousRow){
    const index=cardsOf().findIndex(c=>c.key===previousRow)
    if(index>=0)data.step=index
  }
  currentHash=hash
  document.title=SNAP.restaurant.name+' · '+harvestYear()+' Harvest Calendar'
  root.render(<Page first={data} durable={durable} key={++release}/>)
}
async function boot(){
  const match=location.pathname.match(/^(\/f\/[a-z0-9][a-z0-9-]{1,31})?\/r\/([A-Za-z0-9_-]{43})\/?$/)
  const sample=/^\/sample\/?$/.test(location.pathname)
  if(!match&&!sample){
    root.render(<Plain text="Open the chef link from the farm to see your harvest."/>)
    return
  }
  const photos=fetch('/photos/index.json',{credentials:'omit'}).then(r=>r.ok?r.json():null).catch(()=>null)
  const key=match?match[2]:'sample'
  if(match){
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))
    localKey=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
  }else localKey=key
  const catalog=await Promise.race([photos,new Promise(resolve=>setTimeout(()=>resolve(null),2500))])
  for(const [id,sizes] of Object.entries<any>((catalog as any)?.photos||{})){
    if(sizes['640']&&sizes['1280'])nativePhoto[id]=[sizes['1280'][0]||1280,sizes['1280'][1]||850]
  }
  if(sample){
    const res=await fetch('/sample/snapshot.json',{cache:'no-store'})
    if(!res.ok)throw Error()
    display(await res.json())
    return
  }
  const endpoint=(match![1]||'')+'/api/s/'+key
  const idle=()=>!shelf.monthEditing&&!shelf.cal?.sheet&&!document.activeElement?.matches('input,textarea')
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
  stop=followSheet(idle,body=>{
    const next=readPublished(body,SNAP)
    if(!next)throw Error()
    display(next)
  },endpoint,state)
}
boot().catch(()=>root.render(<Plain text="The calendar could not load. Reopen your link to try again."/>))
