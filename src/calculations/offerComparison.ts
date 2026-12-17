// Comparing the banks' offers: costs on top of the payments, a stress scenario, and rates track by track.
import type { DraftTrack } from '../types.ts'
import type { OfferCosts, Proposal } from '../storage/crm.ts'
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
  id: string; bank: string; chosen: boolean; requested: boolean; validUntil?: string; conditions?: string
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
      id: item.id, bank: isRequested ? 'מבוקש' : item.bank, chosen: item.status === 'chosen', requested: isRequested,
      validUntil: item.validUntil, conditions: item.conditions?.trim() || undefined,
      summary, extra, totalCost: extra === undefined ? undefined : summary.total + extra, stressPeak: stressPeak(item.mix), mix: item.mix,
    }]
  })
}

// One row per track of each kind, matched across offers by kind and order: the first prime with the first prime.
export function rateRows(columns: OfferColumn[]) {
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
