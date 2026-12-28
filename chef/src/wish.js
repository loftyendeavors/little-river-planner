// The planning list: what a chef would like grown, kept on this phone until it is sent to the farm as a note.
// It reserves no harvest and never becomes demand by itself.
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
export const LIMIT = 1500
export const blankList = () => ({picks:{}, note:'', sent:null})
export const blankWish = kind => ({on:false, varieties:[], amount:'', unit:kind==='micro'?'trays':kind==='flower'?'bunches':'lb', months:[], note:''})

// Months read as runs: Jun – Aug, Oct.
export function monthsText(months) {
  const list = [...new Set(months)].sort((a,b) => a-b)
  const runs = []
  for (const m of list) {
    const last = runs[runs.length-1]
    if (last && last[1]===m-1) last[1] = m
    else runs.push([m,m])
  }
  return runs.map(([a,b]) => a===b ? MON[a] : MON[a]+' – '+MON[b]).join(', ')
}
const ONE = {heads:'head',bunches:'bunch',pints:'pint',flats:'flat',trays:'tray',stems:'stem'}
const MANY = Object.fromEntries(Object.entries(ONE).map(([many,one]) => [one,many]))
const amountText = wish => {
  const n = Number(wish.amount)
  return n>0 ? n+' '+(n===1 && ONE[wish.unit] || wish.unit)+' a week' : ''
}
// On the page a run of months reads Jun to Jul. The farm's note keeps its dash, which is read back.
export const monthsSaid = months => monthsText(months).replace(/ – /g,' to ')
// A picked crop's card says its amount and its months, a line each.
export const wishLines = wish => [amountText(wish), monthsSaid(wish.months || [])].filter(Boolean)
export function wishText(wish) {
  return [amountText(wish), monthsText(wish.months || []), (wish.varieties || []).join(', '), (wish.note || '').trim().replace(/\s+/g,' ')].filter(Boolean).join(' · ')
}
// A list sent before this page said "1 head" still counts as sent.
const oneOf = text => text.replace(/(^|[^\d.])1 (heads|bunches|pints|flats|trays|stems) a week/g,(_,before,unit) => before+'1 '+ONE[unit]+' a week')
// Only crops still on the farm's list are kept, in the order the page shows them.
export const wished = (list,crops) => crops.filter(c => list.picks[c.key]?.on)
export const listLines = (list,crops) => wished(list,crops).map(c => [c.food,wishText(list.picks[c.key])].filter(Boolean).join(' · '))
// What the farm would read. The same words mean nothing is waiting to be sent.
export const listWords = (list,crops) => [...listLines(list,crops),(list.note || '').trim()].filter(Boolean).join('\n')
export function listWaiting(list,crops) {
  const words = listWords(list,crops)
  return list.sent==null ? !!words : words!==list.sent
}
// One note, or as many as it takes. A note holds 1,500 characters and a line is never split between two.
export function listNotes(list,crops) {
  const lines = listLines(list,crops), note = (list.note || '').trim()
  const again = !!list.sent
  if (!lines.length && !note) return again ? ['Season planning · Please drop my earlier list.'] : []
  const head = 'Season planning · '+lines.length+(lines.length===1?' crop':' crops')+(again?' · replaces my earlier list':'')
  const body = [...lines, ...(note ? note.match(/[\s\S]{1,1100}/g).map(t => '“'+t.trim()+'”') : [])]
  const parts = [[]]
  for (const line of body.map(t => t.slice(0,1200))) {
    const last = parts[parts.length-1]
    if ([...last,line].join('\n').length>LIMIT-head.length-24 && last.length) parts.push([line])
    else last.push(line)
  }
  return parts.map((part,i) => head+(parts.length>1?' · part '+(i+1)+' of '+parts.length:'')+'\n'+part.join('\n'))
}
// The list as the farm holds it, read back from the chef's own notes, so a second phone or a laptop starts from what the
// kitchen already sent. Null when the farm holds none, or only part of one.
const listNote = n => n.side==='chef' && n.planning && /^Season planning · /.test(n.text)
// When the farm last took a list in.
export const listSentAt = notes => (notes || []).filter(listNote).at(-1)?.at || ''
export function listFrom(notes,crops) {
  const sent = (notes || []).filter(listNote).map(n => n.text)
  let texts
  for (let end = sent.length-1; end>=0 && !texts; end--) {
    const [,i,n] = /^[^\n]* · part (\d+) of (\d+)(?:\n|$)/.exec(sent[end]) || [0,1,1]
    const set = sent.slice(Math.max(0,end-n+1),end+1)
    if (+i===+n && set.length===+n && set.every((t,k) => +n===1 || t.split('\n')[0].endsWith(' · part '+(k+1)+' of '+n))) texts = set
  }
  if (!texts) return null
  const body = texts.flatMap(t => t.split('\n').slice(1)).join('\n')
  const quote = /(?:^|\n)“([\s\S]*)”$/.exec(body)
  const picks = {}
  for (const line of (quote ? body.slice(0,quote.index) : body).split('\n')) {
    const [food,...parts] = line.split(' · ')
    const crop = crops.find(c => c.food===food)
    if (crop) picks[crop.key] = readWish(parts,crop)
  }
  const list = {picks,note:quote ? quote[1].replace(/”\n“/g,'\n') : '',sent:null}
  return {...list,sent:listWords(list,crops)}
}
// Where the page starts. With nothing unsent here the farm's copy stands, whichever device sent it. Picks made before this
// browser knew of that copy are added to it. A list changed here after sending is the chef's latest word, and replaces it.
export function startList(here,notes,crops) {
  const held = listFrom(notes,crops)
  if (!held) return here
  if (!listWaiting(here,crops)) return held.sent===here.sent ? here : held
  if (here.sent!=null) return {...here,sent:held.sent}
  const mine = Object.fromEntries(Object.entries(here.picks).filter(([,w]) => w.on))
  return {picks:{...held.picks,...mine},note:here.note.trim() ? here.note : held.note,sent:held.sent}
}
// One line's parts, always in this order: amount, months, varieties, a word to the farm. Any of them may be missing.
function readWish(parts,crop) {
  const wish = {...blankWish(crop.kind),on:true}, rest = [...parts]
  const amount = /^(\d+(?:\.\d+)?) (\S+) a week$/.exec(rest[0] || '')
  if (amount) { wish.amount = amount[1]; wish.unit = MANY[amount[2]] || amount[2]; rest.shift() }
  const months = (rest[0] || '').split(', ').map(run => run.split(' – ').map(m => MON.indexOf(m)))
  if (months.every(run => run.length<3 && run.every(m => m>=0))) {
    wish.months = months.flatMap(([a,b=a]) => Array.from({length:b-a+1},(_,k) => a+k))
    rest.shift()
  }
  let left = rest[0] || ''
  const kinds = [...crop.varieties].sort((a,b) => b.length-a.length), found = []
  while (left) {
    const name = kinds.find(v => left===v || left.startsWith(v+', '))
    if (!name) break
    found.push(name)
    left = left.slice(name.length+2)
  }
  if (found.length && !left) { wish.varieties = found; rest.shift() }
  return {...wish,note:rest.join(' · ')}
}
export function readList(raw) {
  let saved
  try { saved = JSON.parse(raw || 'null') } catch { saved = null }
  if (!saved || typeof saved!=='object' || !saved.picks || typeof saved.picks!=='object' || Array.isArray(saved.picks)) return blankList()
  const picks = {}
  for (const [key,w] of Object.entries(saved.picks)) {
    if (!w || typeof w!=='object') continue
    picks[key] = {...blankWish(), on:!!w.on, varieties:Array.isArray(w.varieties) ? w.varieties.filter(v => typeof v==='string') : [],
      amount:String(w.amount ?? ''), unit:typeof w.unit==='string' ? w.unit : 'lb',
      months:Array.isArray(w.months) ? w.months.filter(m => Number.isInteger(m) && m>=0 && m<12) : [], note:String(w.note ?? '')}
  }
  return {picks, note:String(saved.note ?? ''), sent:typeof saved.sent==='string' ? oneOf(saved.sent) : null}
}
