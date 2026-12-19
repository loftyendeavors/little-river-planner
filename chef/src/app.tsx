// The chef's page of a chef link (round 10, the build of the kept drawings, owner's word Dec 18, 6:50–7:00 pm):
//   the interview, one simple card a crop type in Vegetables, Flowers and Microgreens, opening on arrival until finished;
//   the Harvest Calendar, Season and Month only, a crop's varieties opening under its row;
//   an amount asked for by tapping week figures on the Month grid, never above the plan's figure;
//   one Review & send. Sample data only: nothing is sent anywhere yet.
// Drawings: docs/design/chef-link-round-9-before-after-2026-12-18.html (the card), chef-link-round-9-calendar-simpler-2026-12-18.html.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ChevronDown, ChevronLeft, ChevronRight, Copy, Heart, Inbox, Mail, MessageCircle, Minus, Plus, RotateCcw, X } from 'lucide-react'
import { load, save, type Answer, type Req, type Saved } from './store'

// ---------- the snapshot, made into rows ----------
type Variety = { id: string, name: string, photo: string, price?: number }
type Row = { id: string, name: string, unit: string, price: number, kind: 'veg' | 'flower' | 'micro', photo: string, min: number, weekly: number[], varieties: Variety[], countWord?: [string, string] }
type Card = { key: string, section: 'veg' | 'flower' | 'micro', row?: Row }

let SNAP: any
let ROWS: Row[] = []
let MIXES: Row[] = []
let HAVE = new Set<string>()
let LINK = 'sample'
const SECTION = { veg: 'Vegetables', flower: 'Flowers', micro: 'Microgreens' }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function init(raw: any) {
  SNAP = raw
  const first = (w: number[]) => { const i = w.findIndex(Boolean); return i < 0 ? 1e9 : i }
  ROWS = (raw.crops || []).map((c: any) => ({ ...c, min: c.min || 0, varieties: c.varieties || [] }))
    .sort((a: Row, b: Row) => first(a.weekly) - first(b.weekly))
  MIXES = ((raw.trays && raw.trays.mixes) || []).map((m: any) => ({ id: m.id, name: m.name, unit: 'tray', price: m.price, kind: 'micro', photo: m.photo, min: 1, weekly: m.weekly, varieties: [] }))
}
const grower = () => SNAP.farm.grower || 'the farm'
const offered = (): ('veg' | 'flower' | 'micro')[] => (['veg', 'flower', 'micro'] as const).filter(k => k === 'micro' ? MIXES.length > 0 : ROWS.some(r => r.kind === k))
const rowsOf = (kind: string) => kind === 'micro' ? MIXES : ROWS.filter(r => r.kind === kind)
const rowById = (id: string) => ROWS.find(r => r.id === id) || MIXES.find(r => r.id === id)
const pickKey = (r: Row) => r.kind === 'micro' ? 'micro' : r.id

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
  return w.map(md).join(', ')
}
const fig = (n: number) => String(Math.round(n * 10) / 10)
const money = (n: number) => '$' + n.toFixed(2)
const UNIT: Record<string, [string, string]> = { lb: ['lb', 'lb'], head: ['head', 'heads'], bunch: ['bunch', 'bunches'], stem: ['stem', 'stems'], each: ['each', 'each'], pint: ['pint', 'pints'], oz: ['oz', 'oz'], tray: ['tray', 'trays'] }
const unitOf = (r: Row, n: number) => (r.countWord || UNIT[r.unit] || [r.unit, r.unit])[n === 1 ? 0 : 1]
const priceOf = (r: Row) => r.unit === 'each' ? money(r.price) + ' each' : money(r.price) + '/' + (UNIT[r.unit] || [r.unit])[0]
const peak = (r: Row) => Math.max(...r.weekly)
function runs(w: number[]) {
  const out: [number, number][] = []
  w.forEach((x, i) => {
    if (!x) return
    const last = out[out.length - 1]
    if (last && i - last[1] <= 2) last[1] = i
    else out.push([i, i])
  })
  return out
}
const step = (r: Row, n: number) => r.unit === 'lb' && n < 10 ? 0.5 : 1
const floorTo = (r: Row, n: number) => { const s = step(r, n); return Math.floor(n / s + 1e-9) * s }

// The figure for a week as the chef sees it: the latest request that holds it wins; never more than the plan's figure.
function shown(r: Row, i: number, reqs: Req[]) {
  for (let k = reqs.length - 1; k >= 0; k--) {
    const q = reqs[k]
    if (q.row === r.id && q.state !== 'withdrawn' && q.weeks.includes(i)) return { amount: Math.min(q.amount, r.weekly[i]), state: q.state, skip: q.amount === 0 }
  }
  return null
}

// ---------- photos (only from the store; none means a plain tile) ----------
// Many of Johnny's photos are square shots set on a 3:2 canvas with white bands at the sides (30 of 72, Dec 18).
// Each photo's bands are found once from the loaded image, and the photo is zoomed past them so it fills its box.
const BANDS = new Map<string, [number, number]>()
function bandsOf(img: HTMLImageElement): [number, number] {
  const w = 64, h = Math.max(1, Math.round(64 * img.naturalHeight / img.naturalWidth))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) return [0, 0]
  g.drawImage(img, 0, 0, w, h)
  const d = g.getImageData(0, 0, w, h).data
  const white = (x: number) => {
    let n = 0
    for (let y = 0; y < h; y++) {
      const i = (y * w + x) * 4
      if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) n++
    }
    return n / h > 0.97
  }
  let l = 0
  while (l < w / 3 && white(l)) l++
  let r = 0
  while (r < w / 3 && white(w - 1 - r)) r++
  return [l > 1 ? (l + 1) / w : 0, r > 1 ? (r + 1) / w : 0]
}
function fit(img: HTMLImageElement, id: string) {
  if (!BANDS.has(id)) {
    try { BANDS.set(id, bandsOf(img)) } catch { BANDS.set(id, [0, 0]) }
  }
  const [l, r] = BANDS.get(id)!
  const box = img.parentElement!.getBoundingClientRect()
  if (!(l + r) || !box.width) { img.style.transform = ''; return }
  const s0 = Math.max(box.width / img.naturalWidth, box.height / img.naturalHeight)
  const content = img.naturalWidth * (1 - l - r) * s0
  const k = Math.max(1, box.width / content)
  const dx = (l - r) / 2 * img.naturalWidth * s0
  img.style.transform = 'translateX(' + (-dx * k).toFixed(1) + 'px) scale(' + k.toFixed(3) + ')'
  img.dataset.bands = l.toFixed(3) + ' ' + r.toFixed(3)
}
function Pic({ id, alt = '', card = false, eager = false }: { id?: string, alt?: string, card?: boolean, eager?: boolean }) {
  const [broken, setBroken] = useState(false)
  const ref = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const img = ref.current
    if (!img || !id) return
    const again = () => { if (img.complete && img.naturalWidth) fit(img, id) }
    const ro = new ResizeObserver(again)
    ro.observe(img.parentElement!)
    return () => ro.disconnect()
  }, [id, broken])
  if (!id || !HAVE.has(id) || broken) return <span className="pic none" aria-hidden="true"/>
  const small = '/photos/' + id + '-640.jpg'
  const common = { ref, className: 'pic', alt, decoding: 'async' as const, onError: () => setBroken(true), onLoad: (e: any) => fit(e.currentTarget, id) }
  if (!card) return <img {...common} src={small} loading={eager ? 'eager' : 'lazy'}/>
  return <img {...common} src={'/photos/' + id + '-1280.jpg'} srcSet={small + ' 640w, /photos/' + id + '-1280.jpg 1280w'} sizes="(min-width: 900px) 560px, 100vw" loading="eager"/>
}
const Mark = () => <i className="mark" aria-hidden="true"/>

function Brand() {
  return <div className="brand"><Mark/><b>{SNAP.farm.name || 'The farm'}</b><span className="who">{SNAP.restaurant.name}</span>{SNAP.sample && <span className="tag">Sample figures</span>}</div>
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
  const out: Card[] = []
  for (const k of offered()) {
    if (k === 'micro') out.push({ key: 'micro', section: 'micro' })
    else for (const r of rowsOf(k)) out.push({ key: r.id, section: k, row: r })
  }
  return out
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
  const onScroll = () => setPage(Math.round(row.current!.scrollLeft / pageWidth()))
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      go(e.key === 'ArrowRight' ? 1 : -1)
    }
  }
  return <div className="varieties">
    <div className="varHead">
      <span><b>{label}</b><span className="anyLike"> · <Heart size={13} aria-hidden="true" className="inline"/> any you like</span></span>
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

function Interview({ data, set, done }: { data: Saved, set: (f: (d: Saved) => Saved) => void, done: () => void }) {
  const cards = useMemo(cardsOf, [])
  const index = Math.min(data.step, cards.length - 1)
  const card = cards[index]
  const inSection = cards.filter(c => c.section === card.section)
  const nth = inSection.indexOf(card) + 1
  const answer = data.picks[card.key]
  const top = useRef<HTMLHeadingElement>(null)
  useEffect(() => { top.current?.focus({ preventScroll: true }) }, [index])
  const answerWith = (a: Answer) => {
    const last = index === cards.length - 1
    set(d => ({ ...d, picks: { ...d.picks, [card.key]: a }, step: last ? 0 : index + 1, status: last ? 'done' : 'picking' }))
    if (last) done()
  }
  const back = () => set(d => ({ ...d, step: Math.max(0, index - 1) }))
  const heart = (row: string, id: string) => set(d => {
    const now = d.hearts[row] || []
    return { ...d, hearts: { ...d.hearts, [row]: now.includes(id) ? now.filter(x => x !== id) : [...now, id] } }
  })
  const r = card.row
  const micro = card.section === 'micro'
  const weekly = micro ? MIXES[0].weekly.map((_, i) => Math.max(...MIXES.map(m => m.weekly[i]))) : r!.weekly
  const first = weekly.findIndex(Boolean)
  const last = weekly.length - 1 - [...weekly].reverse().findIndex(Boolean)
  const name = micro ? 'Microgreens' : r!.name
  const prices = MIXES.map(m => m.price)
  const price = micro ? (Math.min(...prices) === Math.max(...prices) ? money(prices[0]) : money(Math.min(...prices)) + '–' + money(Math.max(...prices))) + '/tray' : priceOf(r!)
  const items: Variety[] = micro ? MIXES.map(m => ({ id: m.id, name: m.name, photo: m.photo, price: m.price })) : r!.varieties
  const heartKey = micro ? 'micro' : r!.id
  const photo = micro ? (SNAP.trays.photo || MIXES[0].photo) : r!.photo
  return <div className="interview">
    <header className="top">
      <Brand/>
      <button className="quiet" onClick={done}>Skip<ChevronRight size={16}/></button>
    </header>
    <main className="card ask" aria-labelledby="cardName">
      <div className="askBar">
        <button className="quiet" onClick={back} disabled={index === 0}><ChevronLeft size={16}/>Back</button>
        <span className="count"><b>{SECTION[card.section]}</b> {nth} of {inSection.length}</span>
      </div>
      <div className="progress" aria-hidden="true"><i style={{ width: ((index + 1) / cards.length * 100) + '%' }}/></div>
      <div className="askBody">
        <div className="hero"><Pic id={photo} alt={name} card/></div>
        <div className="askSide">
          <div className="facts">
            <h2 id="cardName" tabIndex={-1} ref={top}>{name}</h2>
            <span className="price">{price}</span>
            <span className="when"><span className="nowrap">{first >= 0 ? span(first, last) : ''}</span>{!micro && r!.varieties.length === 1 && <> · {r!.varieties[0].name}</>}</span>
          </div>
          {items.length > 1 && <Tiles key={card.key} items={items} hearts={data.hearts[heartKey] || []} onHeart={id => heart(heartKey, id)} label={items.length + (micro ? ' microgreens' : ' varieties')}/>}
          <div className="answers">
            <button className="btn" aria-pressed={answer === 'no'} onClick={() => answerWith('no')}><X size={16}/>Not interested</button>
            <button className="btn main" aria-pressed={answer === 'yes'} onClick={() => answerWith('yes')}>Interested</button>
          </div>
          <button className="quiet later" aria-pressed={answer === 'later'} onClick={() => answerWith('later')}>Decide later<ChevronRight size={16}/></button>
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

function Season({ rows, open, toggle, data, heart, ask }: any) {
  return <>{rows.map((r: Row) => {
    const rs = runs(r.weekly)
    const many = r.varieties.length > 1
    const isOpen = open === r.id && many
    return <section key={r.id} className={'row season' + (isOpen ? ' open' : '')}>
      <RowHead r={r} many={many} isOpen={isOpen} toggle={toggle} data={data} sub={many ? r.varieties.length + ' varieties' : r.varieties[0]?.name || ''}>
        <span className="dates"><span className="nowrap">{span(rs[0][0], rs[0][1])}</span>
          {rs.length === 2 && <small>Returns <span className="nowrap">{span(rs[1][0], rs[1][1])}</span></small>}
          {rs.length > 2 && <small>Then on and off to <span className="nowrap">{md(rs[rs.length - 1][1])}</span></small>}
        </span>
        <span className="figs">
          <span className="upto">up to <b className="nowrap">{fig(peak(r))} {unitOf(r, peak(r))}</b> <small>a week</small></span>
          <span className="cost"><b className="nowrap">{money(r.price)}</b> <small>{r.unit === 'each' ? 'each' : 'per ' + (UNIT[r.unit] || [r.unit])[0]}</small></span>
        </span>
      </RowHead>
      {isOpen && <VarietyList r={r} data={data} heart={heart} ask={ask}/>}
    </section>
  })}</>
}

function RowHead({ r, many, isOpen, toggle, data, sub, children }: any) {
  const asked = data.requests.filter((q: Req) => q.row === r.id && q.state !== 'withdrawn')
  const latest = asked[asked.length - 1]
  const inner = <>
    <span className="thumb"><Pic id={r.photo}/></span>
    <span className="name"><b>{r.name}</b>
      {sub && <small>{sub}</small>}
      {latest && <small className={latest.state === 'draft' ? 'asked' : 'sent'}>{latest.state === 'draft' ? 'Asked: ' : 'Sent: '}{latest.amount ? fig(latest.amount) + ' ' + unitOf(r, latest.amount) + ' a week' : 'skip'}, {weeksText(latest.weeks)}{asked.length > 1 ? ' · +' + (asked.length - 1) : ''}</small>}
    </span>
    {children}
  </>
  if (!many) return <div className="head">{inner}<span className="chev" aria-hidden="true"/></div>
  return <button className="head" aria-expanded={isOpen} aria-label={r.name + ', ' + r.varieties.length + ' varieties'} onClick={() => toggle(r.id)}>{inner}<span className="chev"><ChevronDown size={18}/></span></button>
}

function VarietyList({ r, data, heart, ask }: any) {
  const hearts = data.hearts[r.id] || []
  return <div className="varList">
    {r.varieties.map((v: Variety) => {
      const on = hearts.includes(v.id)
      return <div key={v.id} className="variety">
        <span className="thumb"><Pic id={v.photo}/></span>
        <span className="vName">{v.name}</span>
        <button className="heartKey" aria-pressed={on} aria-label={(on ? 'Hearted: ' : 'Heart ') + v.name} onClick={() => heart(r.id, v.id)}><Heart size={18} fill={on ? 'currentColor' : 'none'}/></button>
      </div>
    })}
    <p className="fine">Amounts are for all {r.varieties.length} varieties together. A heart tells {grower()} which you’d like most.</p>
    {ask && <button className="btn askBtn" onClick={() => ask(r)}>Ask for an amount<ChevronRight size={16}/></button>}
  </div>
}

function MonthGrid({ rows, month, open, toggle, data, heart, sel, tap }: any) {
  return <>
    <div className="weekHead" style={{ '--weeks': month.weeks.length } as any}>
      <span>Tap the weeks you want</span>
      <span className="cols">{month.weeks.map((i: number) => <span key={i}>{md(i)}</span>)}</span>
    </div>
    {rows.map((r: Row) => {
      const many = r.varieties.length > 1
      const isOpen = open === r.id && many
      const sub = priceOf(r) + (many ? ' · ' + r.varieties.length + ' varieties' : r.varieties[0] ? ' · ' + r.varieties[0].name : '')
      return <section key={r.id} className={'row month' + (isOpen ? ' open' : '')} style={{ '--weeks': month.weeks.length } as any}>
        <div className="monthLine">
          <RowHead r={r} many={many} isOpen={isOpen} toggle={toggle} data={data} sub={sub}/>
          <span className="cells">{month.weeks.map((i: number) => {
            const plan = r.weekly[i]
            if (!plan) return <span key={i} className="cell empty" aria-hidden="true"/>
            const s = shown(r, i, data.requests)
            const chosen = sel && sel.row === r.id && sel.weeks.includes(i)
            const edge = r.min && plan < r.min
            const label = s ? (s.skip ? 'Skip' : fig(s.amount)) : edge ? (i <= r.weekly.indexOf(peak(r)) ? 'First' : 'Last') : fig(plan)
            const unit = s && s.skip ? '' : edge && !s ? 'picks' : unitOf(r, s ? s.amount : plan)
            return <button key={i} className={'cell' + (s ? ' ' + s.state : '')} aria-pressed={!!chosen}
              aria-label={r.name + ', week of ' + md(i) + ': ' + (s ? (s.skip ? 'skip' : fig(s.amount) + ' ' + unitOf(r, s.amount)) + (s.state === 'draft' ? ' asked' : ' sent') + ', plan ' : '') + fig(plan) + ' ' + unitOf(r, plan)}
              onClick={() => tap(r, i)}><b>{label}</b>{unit && <small>{unit}</small>}</button>
          })}</span>
        </div>
        {isOpen && <VarietyList r={r} data={data} heart={heart}/>}
      </section>
    })}
  </>
}

// The bar at the foot: one crop, its chosen weeks, an amount a week never above the plan's figure.
function AskBar({ sel, set, add, skip }: any) {
  const r: Row = rowById(sel.row)!
  const most = Math.max(...sel.weeks.map((i: number) => r.weekly[i]))
  const max = floorTo(r, most)
  const can = max >= (r.min || 0) && max > 0
  const [typed, setTyped] = useState(String(sel.amount))
  useEffect(() => setTyped(String(sel.amount)), [sel.amount])
  const clamp = (n: number) => Math.min(max, Math.max(r.min || step(r, 0), n))
  const move = (d: number) => set({ ...sel, amount: clamp(Math.round((sel.amount + d * step(r, sel.amount + (d < 0 ? -0.01 : 0))) * 10) / 10) })
  const commit = () => {
    const n = Number(typed)
    const next = Number.isFinite(n) && n > 0 ? clamp(floorTo(r, n)) : sel.amount
    set({ ...sel, amount: next })
    setTyped(String(next))
  }
  const n = sel.weeks.length
  return <div className="bar" role="region" aria-label={'Ask for ' + r.name}>
    <div className="barWhat"><b>{r.name} · <span className="nowrap">{weeksText(sel.weeks)}</span></b><small>{n} {n === 1 ? 'week' : 'weeks'} chosen</small></div>
    {can ? <>
      <div className="stepper">
        <button className="press" aria-label="Less" disabled={sel.amount <= (r.min || step(r, 0))} onClick={() => move(-1)}><Minus size={18}/></button>
        <label className="amount"><input inputMode="decimal" aria-label={'Amount a week, in ' + unitOf(r, 2)} value={typed} onChange={e => setTyped(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') commit() }}/><span>{unitOf(r, sel.amount)}</span></label>
        <button className="press" aria-label="More" disabled={sel.amount >= max} onClick={() => move(1)}><Plus size={18}/></button>
      </div>
      <small className="upto">up to <span className="nowrap">{fig(max)} {unitOf(r, max)}</span> a week</small>
      <button className="btn main" onClick={add}>Add to my requests</button>
    </> : <small className="upto">Less than the {fig(r.min)} {unitOf(r, r.min)} {grower()} can promise.</small>}
    <button className="btn quietBtn" onClick={skip}>Skip these weeks</button>
  </div>
}

function Sheet({ title, close, children }: any) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const was = document.activeElement as HTMLElement
    box.current?.querySelector<HTMLElement>('button, textarea, input, a')?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    addEventListener('keydown', esc)
    return () => { removeEventListener('keydown', esc); was?.focus?.() }
  }, [])
  return <div className="veil" onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={box}>
      <div className="sheetHead"><h2>{title}</h2><button className="key" aria-label="Close" onClick={close}><X size={18}/></button></div>
      {children}
    </div>
  </div>
}

function reqLine(q: Req) {
  if (!q.row) return q.text || ''
  const r = rowById(q.row)
  if (!r) return ''
  return (q.amount ? fig(q.amount) + ' ' + unitOf(r, q.amount) + ' a week' : 'Skip') + ' · ' + weeksText(q.weeks)
}

function Review({ data, set, edit, close, farm }: any) {
  const drafts: Req[] = data.requests.filter((q: Req) => q.state === 'draft')
  const sent: Req[] = data.requests.filter((q: Req) => q.state !== 'draft')
  const [just, setJust] = useState(false)
  const send = () => {
    const id = 'b' + Date.now()
    set((d: Saved) => ({ ...d, requests: d.requests.map(q => q.state === 'draft' ? { ...q, state: 'sent', batch: id } : q), batches: [...d.batches, { id, at: new Date().toISOString(), ids: drafts.map(q => q.id) }] }))
    setJust(true)
  }
  const remove = (id: string) => set((d: Saved) => ({ ...d, requests: d.requests.filter(q => q.id !== id) }))
  const flip = (id: string) => set((d: Saved) => ({ ...d, requests: d.requests.map(q => q.id === id ? { ...q, state: q.state === 'sent' ? 'withdrawn' : 'sent' } : q) }))
  const item = (q: Req, tail: React.ReactNode) => {
    const r = q.row ? rowById(q.row) : null
    const est = r && q.amount ? money(q.amount * r.price) : ''
    return <div key={q.id} className={'reqItem ' + q.state}>
      <span className="thumb"><Pic id={r?.photo}/></span>
      <span className="name"><b>{r ? r.name : 'Suggestion'}</b><small>{reqLine(q)}</small>{est && <small>Est. {est} a week</small>}</span>
      <span className="reqKeys">{tail}</span>
    </div>
  }
  return <Sheet title="Your requests" close={close}>
    {just && <p className="done" role="status">Sent to {grower()}.{SNAP.sample ? ' This is a sample: nothing has left this page.' : ''}</p>}
    {!drafts.length && !sent.length && <p className="fine">No requests yet. In Month, tap the week figures you want.</p>}
    {drafts.length > 0 && <>
      <h3>To send</h3>
      {drafts.map(q => item(q, <>{q.row && <button className="btn small" onClick={() => edit(q)}>Edit</button>}<button className="btn small" onClick={() => remove(q.id)}>Remove</button></>))}
      <p className="fine">This is an estimate for {grower()}, not a reservation.</p>
      <button className="btn main wide" onClick={send}>Send {drafts.length} {drafts.length === 1 ? 'request' : 'requests'}</button>
    </>}
    {sent.length > 0 && <>
      <h3>Sent</h3>
      {sent.map(q => item(q, <button className="btn small" onClick={() => flip(q.id)}>{q.state === 'sent' ? 'Withdraw' : 'Restore'}</button>))}
    </>}
    {SNAP.sample && data.batches.length > 0 && <button className="quiet farmLink" onClick={farm}>What the farm receives (sample)<ChevronRight size={16}/></button>}
  </Sheet>
}

function Suggest({ set, close }: any) {
  const [text, setText] = useState('')
  const add = () => {
    set((d: Saved) => ({ ...d, requests: [...d.requests, { id: 'q' + Date.now(), row: '', weeks: [], amount: 0, text: text.trim(), state: 'draft' }] }))
    close()
  }
  return <Sheet title="Suggest a crop or variety" close={close}>
    <label className="field"><span>What would you like {grower()} to grow?</span>
      <textarea rows={4} value={text} onChange={e => setText(e.target.value)} placeholder="A crop, a variety, when you’d use it"/></label>
    <p className="fine">It joins your requests, sent together.</p>
    <button className="btn main wide" disabled={!text.trim()} onClick={add}>Add to my requests</button>
  </Sheet>
}

// Sample only: what one sent batch makes on the farm's side, until the planner's inbox exists (#731).
function FarmPreview({ data, close }: any) {
  const batch = data.batches[data.batches.length - 1]
  const reqs: Req[] = batch.ids.map((id: string) => data.requests.find((q: Req) => q.id === id)).filter(Boolean)
  const lines = reqs.map(q => (q.row ? rowById(q.row)?.name + ': ' : 'Suggestion: ') + reqLine(q) + (q.state === 'withdrawn' ? ' (withdrawn)' : ''))
  const subject = SNAP.restaurant.name + ' · ' + reqs.length + (reqs.length === 1 ? ' request' : ' requests')
  return <Sheet title="What the farm receives" close={close}>
    <p className="fine">Sample preview. One entry in the planner and one short email for each batch sent.</p>
    <h3><Inbox size={16}/>In the planner, Successions</h3>
    <div className="preview"><b>{subject}</b>{lines.map((l, k) => <p key={k}>{l}</p>)}</div>
    <h3><Mail size={16}/>Email to {grower()}</h3>
    <div className="preview"><b>{subject}</b>{lines.slice(0, 3).map((l, k) => <p key={k}>{l}</p>)}{lines.length > 3 && <p>+ {lines.length - 3} more in the planner</p>}<p>Review in Successions.</p></div>
  </Sheet>
}

// "Text Joshua": Messages with the text filled in when the link carries the farm's phone; Copy only without one.
function TextKey({ data }: { data: Saved }) {
  const [said, setSaid] = useState('')
  const body = 'Hi ' + grower() + ', it’s ' + SNAP.restaurant.name + '. '
  const phone = SNAP.farm.phone
  const name = 'Text ' + grower()
  if (phone) return <a className="btn textKey" aria-label={name} href={'sms:' + (phone.length === 10 ? '+1' : '+') + phone + '?&body=' + encodeURIComponent(body)}><MessageCircle size={16}/><span className="wideOnly">{name}</span></a>
  const copy = async () => {
    try { await navigator.clipboard.writeText(body); setSaid('Copied. Paste it into a message to ' + grower() + '.') }
    catch { setSaid('Write to ' + grower() + ': ' + body) }
    setTimeout(() => setSaid(''), 4000)
  }
  return <><button className="btn textKey" onClick={copy} aria-label={'Copy a text for ' + grower()}><Copy size={16}/><span className="wideOnly">Copy text for {grower()}</span></button>
    {said && <p className="toast" role="status">{said}</p>}</>
}

function Calendar({ data, set, redo, durable }: { data: Saved, set: (f: (d: Saved) => Saved) => void, redo: () => void, durable: boolean }) {
  const kinds = offered()
  const months = useMemo(monthsOf, [])
  const [mode, setMode] = useState<'Season' | 'Month'>('Season')
  const [kind, setKind] = useState(kinds[0])
  const firstMonth = (k: string) => Math.max(0, months.findIndex(mo => rowsOf(k).some(r => mo.weeks.some(i => r.weekly[i]))))
  const [mi, setMi] = useState(() => firstMonth(kinds[0]))
  const [open, setOpen] = useState('')
  const [sel, setSel] = useState<{ row: string, weeks: number[], amount: number, editing?: string } | null>(null)
  const [sheet, setSheet] = useState<'' | 'review' | 'suggest' | 'farm'>('')
  const [showPassed, setShowPassed] = useState(false)
  const month = months[mi]
  const passed = (r: Row) => data.picks[pickKey(r)] === 'no'
  const all = rowsOf(kind)
  const inMonth = (r: Row) => month.weeks.some(i => r.weekly[i])
  const base = mode === 'Month' ? all.filter(inMonth) : all
  const rows = base.filter(r => showPassed || !passed(r))
  const hiddenCount = base.filter(passed).length
  const drafts = data.requests.filter(q => q.state === 'draft').length
  const toggle = (id: string) => setOpen(o => o === id ? '' : id)
  const heart = (row: string, id: string) => set(d => {
    const now = d.hearts[row] || []
    return { ...d, hearts: { ...d.hearts, [row]: now.includes(id) ? now.filter(x => x !== id) : [...now, id] } }
  })
  const fresh = (r: Row, weeks: number[]) => floorTo(r, Math.max(...weeks.map(i => r.weekly[i])))
  const tap = (r: Row, i: number) => setSel(s => {
    if (!s || s.row !== r.id) return { row: r.id, weeks: [i], amount: fresh(r, [i]) }
    const weeks = s.weeks.includes(i) ? s.weeks.filter(x => x !== i) : [...s.weeks, i].sort((a, b) => a - b)
    if (!weeks.length) return null
    const max = fresh(r, weeks)
    return { ...s, weeks, amount: s.editing ? Math.min(s.amount, max) : max }
  })
  const commit = (amount: number) => {
    const s = sel!
    set(d => {
      const others = d.requests.filter(q => q.id !== s.editing).map(q => q.row === s.row && q.state === 'draft' ? { ...q, weeks: q.weeks.filter(w => !s.weeks.includes(w)) } : q)
        .filter(q => !q.row || q.weeks.length)
      return { ...d, requests: [...others, { id: s.editing || 'q' + Date.now(), row: s.row, weeks: s.weeks, amount, state: 'draft' }] }
    })
    setSel(null)
  }
  const ask = (r: Row) => {
    const k = months.findIndex(mo => mo.weeks.some(i => r.weekly[i]))
    setMode('Month')
    setMi(Math.max(0, k))
  }
  const edit = (q: Req) => {
    const r = rowById(q.row)!
    setSheet('')
    setKind(r.kind)
    setMode('Month')
    setMi(months.findIndex(mo => mo.weeks.includes(q.weeks[0])))
    setSel({ row: q.row, weeks: q.weeks, amount: q.amount || fresh(r, q.weeks), editing: q.id })
  }
  useEffect(() => { if (sel && !rows.some(r => r.id === sel.row)) setSel(null) }, [kind, mi, mode])
  useEffect(() => {
    if (!sel) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !sheet) setSel(null) }
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [sel, sheet])
  const year = SNAP.mondays[0].slice(0, 4)
  return <div className={'calendar' + (sel ? ' asking' : '')}>
    <header className="top">
      <Brand/>
      <span className="topKeys">
        <button className="btn suggest wideOnly" onClick={() => setSheet('suggest')}><Plus size={16}/>Suggest a crop or variety</button>
        <TextKey data={data}/>
        <button className="btn reqKey" onClick={() => setSheet('review')} aria-label={'Your requests' + (drafts ? ', ' + drafts + ' to send' : '')}><Inbox size={16}/><span className="wideOnly">Requests</span>{drafts > 0 && <span className="badge">{drafts}</span>}</button>
      </span>
    </header>
    <button className="btn suggest phoneOnly" onClick={() => setSheet('suggest')}><Plus size={16}/>Suggest a crop or variety</button>
    <Notice durable={durable}/>
    <div className="titleRow">
      <div className="title">
        <h1>{mode === 'Season' ? year + ' Harvest Calendar' : MONTH[month.m] + ' ' + month.y}</h1>
        {mode === 'Month' && <span className="pager">
          <button className="key" aria-label="Previous month" disabled={mi === 0} onClick={() => setMi(mi - 1)}><ChevronLeft size={18}/></button>
          <button className="key" aria-label="Next month" disabled={mi === months.length - 1} onClick={() => setMi(mi + 1)}><ChevronRight size={18}/></button>
        </span>}
      </div>
      <button className="btn redo" onClick={redo}><RotateCcw size={16}/>Redo my crop choices</button>
      <div className="switch" role="group" aria-label="View">
        {(['Season', 'Month'] as const).map(v => <button key={v} aria-pressed={mode === v} onClick={() => setMode(v)}>{v}</button>)}
      </div>
    </div>
    {kinds.length > 1 && <div className="filter" role="group" aria-label="Show">
      {kinds.map(k => <button key={k} className="chip" aria-pressed={kind === k} onClick={() => { setKind(k); if (mode === 'Month' && !rowsOf(k).some(inMonth)) setMi(firstMonth(k)) }}>{SECTION[k]}</button>)}
    </div>}
    <div className="list card">
      {!rows.length && <p className="emptyList">{hiddenCount ? 'You passed on every crop here.' : 'Nothing from the farm in ' + (mode === 'Month' ? MONTH[month.m] : 'this season') + ' for ' + SECTION[kind].toLowerCase() + '.'}</p>}
      {rows.length > 0 && (mode === 'Season'
        ? <Season rows={rows} open={open} toggle={toggle} data={data} heart={heart} ask={ask}/>
        : <MonthGrid rows={rows} month={month} open={open} toggle={toggle} data={data} heart={heart} sel={sel} tap={tap}/>)}
      {hiddenCount > 0 && <button className="quiet passed" onClick={() => setShowPassed(!showPassed)}>{showPassed ? 'Hide the crops you passed on' : 'Show ' + hiddenCount + (hiddenCount === 1 ? ' crop' : ' crops') + ' you passed on'}</button>}
    </div>
    <p className="foot">{SNAP.restaurant.name} · {year} plan{SNAP.updated ? ' · Updated ' + md2(SNAP.updated) : ''}</p>
    {sel && <AskBar sel={sel} set={setSel} add={() => commit(sel.amount)} skip={() => commit(0)}/>}
    {sheet === 'review' && <Review data={data} set={set} edit={edit} close={() => setSheet('')} farm={() => setSheet('farm')}/>}
    {sheet === 'suggest' && <Suggest set={set} close={() => setSheet('')}/>}
    {sheet === 'farm' && <FarmPreview data={data} close={() => setSheet('review')}/>}
  </div>
}
const md2 = (iso: string) => MON[+iso.slice(5, 7) - 1] + ' ' + +iso.slice(8, 10)

// ---------- the page ----------
function App({ first, durable }: { first: Saved, durable: boolean }) {
  const [data, setData] = useState<Saved>(first)
  const [view, setView] = useState<'interview' | 'calendar'>(first.status === 'done' ? 'calendar' : 'interview')
  const set = (f: (d: Saved) => Saved) => setData(d => f(d))
  useEffect(() => { save(LINK, SNAP, data) }, [data])
  useEffect(() => { scrollTo(0, 0) }, [view])
  const redo = () => { setData(d => ({ ...d, step: 0, status: 'picking' })); setView('interview') }
  if (view === 'interview') return <Interview data={data} set={set} done={() => setView('calendar')}/>
  return <Calendar data={data} set={set} redo={redo} durable={durable}/>
}

function Plain({ text }: { text: string }) {
  return <div className="plain" role="alert"><Mark/><p>{text}</p></div>
}

async function boot() {
  const root = createRoot(document.getElementById('root')!)
  try {
    // A restaurant's link is /r/<token>; its snapshot comes from the sync service through this app's Worker (#712).
    // /sample shows the fixture. Anything else names no restaurant and shows nothing of the farm.
    const token = location.pathname.match(/^\/r\/([A-Za-z0-9_-]{16,64})\/?$/)?.[1]
    const src = token ? '/api/s/' + token : location.pathname.replace(/\/$/, '') === '/sample' ? '/sample/snapshot.json' : ''
    if (!src) throw Object.assign(Error('no link'), { nolink: true })
    LINK = token || 'sample'
    const photos = fetch('/photos/index.json').then(r => r.ok ? r.json() : null).catch(() => null)
    const raw = await fetch(src, { cache: 'no-store' }).then(r => {
      if (r.status === 410) throw Object.assign(Error('withdrawn'), { gone: true })
      if (!r.ok) throw Error(String(r.status))
      return r.json()
    })
    init(raw)
    if (!ROWS.length && !MIXES.length) throw Object.assign(Error('empty'), { empty: true })
    const index = await photos
    if (index && index.photos) for (const [id, sizes] of Object.entries<any>(index.photos)) if (sizes['640'] && sizes['1280']) HAVE.add(id)
    document.title = SNAP.restaurant.name + ' · ' + SNAP.mondays[0].slice(0, 4) + ' Harvest Calendar'
    const { data, durable } = load(LINK, SNAP)
    root.render(<App first={data} durable={durable}/>)
  } catch (e: any) {
    const g = 'the farm'
    root.render(<Plain text={e?.gone ? 'This link has been withdrawn. Text ' + g + ' for a new one.' : e?.nolink ? 'Open the link the farm sent you to see your Harvest Calendar.' : e?.empty ? 'Nothing is on your Harvest Calendar yet.' : navigator.onLine ? 'The Harvest Calendar could not be loaded. Try again in a moment.' : 'You’re offline. Open this link again when you have a signal.'}/>)
  }
}
boot()
