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
export function wishText(wish) {
  const amount = Number(wish.amount)>0 ? Number(wish.amount)+' '+wish.unit+' a week' : ''
  return [amount, monthsText(wish.months || []), (wish.varieties || []).join(', '), (wish.note || '').trim().replace(/\s+/g,' ')].filter(Boolean).join(' · ')
}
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
  return {picks, note:String(saved.note ?? ''), sent:typeof saved.sent==='string' ? saved.sent : null}
}
