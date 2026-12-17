// Comparing the banks' offers: costs on top of the payments, a stress scenario, and rates track by track.
import type { DraftTrack } from '../types.ts'
import type { OfferCosts, OfferEvent, Proposal } from '../storage/crm.ts'
import { readNumber, readTrack, summarizeMix } from './mixInput.ts'
import { buildMix, trackTypes } from './schedule.ts'

type Mix = NonNullable<Proposal['mix']>

/** Prime up by 2 points and 3% annual index from the second year: the stress the comparison shows. */
export const stress = { annualIndex: 3, rateChange: 2, changeMonth: 13 } as const

export function stressPeak(mix: Mix) {
  try {
    const total = readNumber(mix.total)
    return buildMix(mix.tracks.map(draft => readTrack(draft, total)), stress).peak
  } catch (problem) {
    if (problem instanceof RangeError) return
    throw problem
  }
}

const amount = (value?: string) => Number(value) || 0

/** Costs on top of the payments: opening and appraisal fees, and the monthly insurance for the whole term.
 * Undefined when none were entered, so an offer without them is not taken for one without costs. */
export function extraCosts(costs: OfferCosts | undefined, months: number) {
  if (!costs || !Object.values(costs).some(Boolean)) return
  return amount(costs.opening) + amount(costs.appraisal) + amount(costs.insurance) * months
}

export type OfferColumn = {
  id: string; bank: string; chosen: boolean; requested: boolean; validUntil?: string; conditions?: string; costs?: OfferCosts; reason?: string
  summary: NonNullable<ReturnType<typeof summarizeMix>>
  extra?: number; totalCost?: number; stressPeak?: number; mix: Mix
}

export function offerColumns(requested: Proposal | undefined, offers: Proposal[]): OfferColumn[] {
  const items = [...(requested ? [{ item: requested, requested: true }] : []), ...offers.map(item => ({ item, requested: false }))]
  return items.flatMap(({ item, requested: isRequested }) => {
    const summary = item.mix && summarizeMix(item.mix)
    if (!summary || !item.mix) return []
    const extra = extraCosts(item.costs, summary.months)
    return [{
      id: item.id, bank: isRequested ? 'שהוגש' : item.bank, chosen: item.status === 'chosen', requested: isRequested,
      validUntil: item.validUntil, conditions: item.conditions?.trim() || undefined, costs: item.costs, reason: item.reason,
      summary, extra, totalCost: extra === undefined ? undefined : summary.total + extra, stressPeak: stressPeak(item.mix), mix: item.mix,
    }]
  })
}

// One row per track of each kind, matched across offers by kind and order: the first prime with the first prime.
export function rateRows(columns: Pick<OfferColumn, 'mix' | 'requested'>[]) {
  const keyed = columns.map(column => {
    const seen = new Map<string, number>()
    return new Map(column.mix.tracks.map(track => {
      const count = (seen.get(track.type) ?? 0) + 1
      seen.set(track.type, count)
      return [`${track.type}#${count}`, track] as const
    }))
  })
  const keys = [...new Set(keyed.flatMap(map => [...map.keys()]))]
  return keys.map(key => {
    const type = key.split('#')[0] as DraftTrack['type']
    const cells = keyed.map((map, index) => {
      const track = map.get(key)
      if (!track) return undefined
      const total = readNumber(columns[index].mix.total)
      try {
        const read = readTrack(track, total)
        return { rate: read.annualRate, months: read.months, margin: type === 'prime' && track.useAnchor ? readNumber(track.margin) : undefined }
      } catch (problem) {
        if (problem instanceof RangeError) return undefined
        throw problem
      }
    })
    const offered = cells.filter((cell, index) => cell && Number.isFinite(cell.rate) && !columns[index].requested).map(cell => cell!.rate)
    const repeated = keys.filter(item => item.startsWith(type + '#')).length > 1
    return { key, label: trackTypes[type] + (repeated ? ` ${key.split('#')[1]}` : ''), cells, best: offered.length > 1 ? Math.min(...offered) : undefined }
  })
}

/** Which bank leads on total cost, first payment and the stress peak; the requested mix is left out. */
export function leaders(columns: OfferColumn[]) {
  const offers = columns.filter(column => !column.requested)
  if (offers.length < 2) return []
  const lowest = (label: string, value: (column: OfferColumn) => number | undefined) => {
    const known = offers.flatMap(column => { const result = value(column); return result === undefined ? [] : [{ bank: column.bank, result }] })
    if (known.length < 2) return []
    const best = known.reduce((a, b) => b.result < a.result ? b : a)
    return [{ label, bank: best.bank }]
  }
  return [
    ...lowest('העלות הכוללת הנמוכה ביותר', column => column.totalCost),
    ...lowest('ההחזר הראשון הנמוך ביותר', column => column.summary.first),
    ...lowest('ההחזר המרבי הנמוך ביותר בתרחיש קיצון', column => column.stressPeak),
  ]
}

const shekels = (value: number) => `${Math.round(value).toLocaleString('en-US')} ₪`

/** What to ask a bank for: each rate, fee and payment where another bank's offer is better. */
export function negotiationPoints(columns: OfferColumn[], id: string): string[] {
  const offers = columns.filter(column => !column.requested)
  const own = offers.find(column => column.id === id)
  if (!own || offers.length < 2) return []
  const others = offers.filter(column => column !== own)
  const points: string[] = []
  const rows = rateRows(offers)
  const index = offers.indexOf(own)
  for (const row of rows) {
    const mine = row.cells[index]
    if (!mine || !Number.isFinite(mine.rate)) continue
    const better = row.cells.map((cell, position) => ({ cell, bank: offers[position].bank }))
      .filter(({ cell }, position) => position !== index && cell && Number.isFinite(cell.rate) && cell.rate < mine.rate - 0.005)
      .sort((a, b) => a.cell!.rate - b.cell!.rate)[0]
    if (better) points.push(`${row.label}: ${mine.rate.toFixed(2)}% לעומת ${better.cell!.rate.toFixed(2)}% ב${better.bank}`)
  }
  const cheaper = (label: string, value: (column: OfferColumn) => number | undefined) => {
    const mine = value(own)
    if (mine === undefined) return
    const best = others.map(column => ({ bank: column.bank, value: value(column) }))
      .filter((item): item is { bank: string; value: number } => item.value !== undefined && item.value < mine - 0.5)
      .sort((a, b) => a.value - b.value)[0]
    if (best) points.push(`${label}: ${shekels(mine)} לעומת ${shekels(best.value)} ב${best.bank}`)
  }
  const cost = (key: keyof OfferCosts) => (column: OfferColumn) => {
    const proposal = column.costs?.[key]
    return proposal ? Number(proposal) : undefined
  }
  cheaper('עמלת פתיחת תיק', cost('opening'))
  cheaper('שמאות', cost('appraisal'))
  cheaper('ביטוחים לחודש', cost('insurance'))
  cheaper('החזר חודשי ראשון', column => column.summary.first)
  cheaper('סך תשלומים', column => column.summary.total)
  return points
}

/** What the negotiation saved on the chosen offer: against the bank's first offer and against the costliest other offer. */
export function offerSavings(columns: OfferColumn[], history: OfferEvent[] = []) {
  const offers = columns.filter(column => !column.requested)
  const chosen = offers.find(column => column.chosen)
  if (!chosen) return
  const firstVersion = history.find(event => event.kind === 'update' && event.total !== undefined)?.total
  const fromFirst = firstVersion !== undefined ? firstVersion - chosen.summary.total : undefined
  const others = offers.filter(column => column !== chosen)
  const costliest = others.length ? others.reduce((a, b) => b.summary.total > a.summary.total ? b : a) : undefined
  const fromCostliest = costliest ? costliest.summary.total - chosen.summary.total : undefined
  return {
    bank: chosen.bank,
    fromFirst: fromFirst !== undefined && fromFirst > 0.5 ? fromFirst : undefined,
    fromCostliest: costliest && fromCostliest !== undefined && fromCostliest > 0.5 ? { bank: costliest.bank, amount: fromCostliest } : undefined,
  }
}
