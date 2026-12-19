// What a chef's page keeps: the interview's answers and hearts, and the chef's requests until they are sent.
// Stage 1: this phone only, per restaurant and season. Stage 2: the link's own record on the sync service (#712),
// with this phone as the fallback when there is no signal. Answers and hearts are preferences, never demand.
export type Answer = 'yes' | 'no' | 'maybe' | 'later'
// A request: an amount a week (0 = skip these weeks) for one crop or microgreen over chosen weeks, or a suggestion (text).
export type Req = { id: string, row: string, weeks: number[], amount: number, text?: string, state: 'draft' | 'sent' | 'withdrawn', batch?: string }
export type Batch = { id: string, at: string, ids: string[] }
export type Saved = {
  step: number
  status: 'new' | 'picking' | 'done'
  picks: Record<string, Answer>
  hearts: Record<string, string[]>
  requests: Req[]
  batches: Batch[]
}

export const blank = (): Saved => ({ step: 0, status: 'new', picks: {}, hearts: {}, requests: [], batches: [] })

const keyOf = (link: string, snap: any) => 'lrf-chef:' + link + ':' + snap.restaurant.id + ':' + (snap.mondays[0] || '')

const valid = (d: any) => !!d && typeof d === 'object' && Number.isInteger(d.step) && typeof d.picks === 'object' && Array.isArray(d.requests)

export function load(link: string, snap: any): { data: Saved, durable: boolean } {
  try {
    const raw = localStorage.getItem(keyOf(link, snap))
    const data = raw ? JSON.parse(raw) : null
    return { data: valid(data) ? { ...blank(), ...data } : blank(), durable: true }
  } catch {
    return { data: blank(), durable: false }
  }
}

export function save(link: string, snap: any, data: Saved): boolean {
  try {
    localStorage.setItem(keyOf(link, snap), JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

