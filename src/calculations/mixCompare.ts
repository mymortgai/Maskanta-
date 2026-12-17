// Comparing the mixes built for a case: each mix in detail, and its strengths and weaknesses
// against the other mixes, the client's wishes and the Bank of Israel limits.
import type { DraftTrack } from '../types.ts'
import type { Client, ProposalMix } from '../storage/crm.ts'
import type { Limits } from '../storage/preferences.ts'
import { readNumber, readTrack, summarizeMix } from './mixInput.ts'
import { mixBrief } from './mixBrief.ts'
import { stress, stressPeak } from './offerComparison.ts'
import { buildMix, trackTypes } from './schedule.ts'
import { formatMoney } from './display.ts'

/** The kinds a mix is split into in its composition bar. */
export const mixParts = {
  fixed: 'קבוע לא צמוד', indexed: 'צמוד למדד', prime: 'פריים', variable: 'משתנה לא צמוד',
} as const
export type MixPart = keyof typeof mixParts
const partOf = (type: DraftTrack['type']): MixPart =>
  type === 'indexed' || type === 'variable-indexed' ? 'indexed' : type === 'prime' ? 'prime' : type === 'variable' ? 'variable' : 'fixed'

export type TrackDetail = { label: string; amount: number; share: number; months: number; rate: string; first: number }
export type MixColumn = {
  id: string
  name: string
  summary: NonNullable<ReturnType<typeof summarizeMix>>
  stress: number
  /** Percent of the amount in each kind of track. */
  parts: Record<MixPart, number>
  tracks: TrackDetail[]
  pros: string[]
  cons: string[]
}

const shekels = (value: number) => formatMoney(Math.round(value), 0)
const percent = (value: number) => `${Math.round(value)}%`

function details(mix: ProposalMix) {
  const total = readNumber(mix.total)
  try {
    const tracks = mix.tracks.map(draft => ({ draft, track: readTrack(draft, total) }))
    const parts: Record<MixPart, number> = { fixed: 0, indexed: 0, prime: 0, variable: 0 }
    for (const { track } of tracks) parts[partOf(track.type)] += track.amount / total * 100
    const base = { annualIndex: Number.isFinite(readNumber(mix.index)) ? readNumber(mix.index) : 0, rateChange: 0, changeMonth: 1 }
    return {
      parts,
      tracks: tracks.map(({ draft, track }): TrackDetail => ({
        label: trackTypes[track.type], amount: track.amount, share: track.amount / total * 100, months: track.months,
        rate: draft.type === 'prime' && draft.useAnchor
          ? `P${readNumber(draft.margin) >= 0 ? '+' : '−'}${Math.abs(readNumber(draft.margin)).toFixed(2)}`
          : `${track.annualRate.toFixed(2)}%`,
        first: buildMix([track], base).first,
      })),
    }
  } catch (problem) {
    if (problem instanceof RangeError) return
    throw problem
  }
}

export type MixCompareInput = { id: string; name: string; mix?: ProposalMix }

/** The complete mixes of a case side by side, with their strengths and weaknesses. */
export function compareMixes(items: MixCompareInput[], client: Client, limits: Limits | undefined, target: number | undefined, today: string) {
  const preferences = client.application?.mixPreferences ?? {}
  const ceiling = Number(preferences.maxPayment) || undefined
  const columns = items.flatMap(item => {
    const summary = item.mix && summarizeMix(item.mix)
    const peak = item.mix && stressPeak(item.mix)
    const detail = item.mix && details(item.mix)
    return item.mix && summary && peak !== undefined && detail
      ? [{ id: item.id, name: item.name, summary, stress: peak, ...detail, pros: [] as string[], cons: [] as string[], mix: item.mix }]
      : []
  })
  const several = columns.length > 1
  const pick = (value: (column: (typeof columns)[number]) => number, highest = false) => several
    ? columns.reduce((best, column) => (highest ? value(column) > value(best) : value(column) < value(best)) ? column : best) : undefined
  const rise = (column: (typeof columns)[number]) => column.stress - column.summary.first
  const cheapest = pick(column => column.summary.total)
  const costliest = pick(column => column.summary.total, true)
  const lowestFirst = pick(column => column.summary.first)
  // Stability is told apart only when the mixes react differently to the stress scenario.
  const spread = several ? Math.max(...columns.map(rise)) - Math.min(...columns.map(rise)) >= 50 : false
  const stablest = spread ? pick(rise) : undefined
  const sensitive = spread ? pick(rise, true) : undefined

  for (const column of columns) {
    const { pros, cons, parts } = column
    if (several && column === cheapest && costliest && costliest !== column) {
      pros.push(`הזול ביותר: חוסך ${shekels(costliest.summary.total - column.summary.total)} לעומת ${costliest.name}`)
    } else if (several && cheapest && column.summary.total - cheapest.summary.total >= 1000) {
      cons.push(`יקר ב־${shekels(column.summary.total - cheapest.summary.total)} לעומת ${cheapest.name}`)
    }
    if (column === lowestFirst) pros.push('ההחזר הראשון הנמוך ביותר')
    if (column === stablest) pros.push(`הכי יציב: בתרחיש קיצון ההחזר עולה רק ב־${shekels(rise(column))}`)
    else if (column === sensitive) cons.push(`הכי רגיש: בתרחיש קיצון ההחזר קופץ ב־${shekels(rise(column))}`)
    else if (rise(column) >= 50) cons.push(`בתרחיש קיצון ההחזר עולה ב־${shekels(rise(column))}`)

    if (parts.indexed < 0.5) pros.push('אין הצמדה למדד')
    else if (parts.indexed >= 50) cons.push(`${percent(parts.indexed)} צמוד למדד: היתרה גדלה עם האינפלציה`)
    if (parts.fixed >= 50) cons.push(`${percent(parts.fixed)} קבוע לא צמוד: עמלת פירעון מוקדם עלולה להיות גבוהה`)
    const flexible = parts.prime + parts.variable
    const early = preferences.changes?.some(change => change === 'early' || change === 'sale' || change === 'inheritance')
    if (parts.prime >= 25 || (early && flexible >= 25)) {
      pros.push(`${percent(flexible)} ${parts.variable >= 0.5 ? 'בפריים ובמשתנה' : 'בפריים'}: אפשר לפרוע מוקדם בלי עמלה גבוהה${early ? ', כפי שהלקוח צופה' : ''}`)
    }
    if (parts.fixed >= 20 && parts.indexed >= 20 && parts.prime >= 20) pros.push('פיזור מאוזן בין סוגי המסלולים')

    if (ceiling !== undefined && column.stress > ceiling && column.summary.first <= ceiling) {
      cons.push(`בתרחיש קיצון ההחזר (${shekels(column.stress)}) עובר את ההחזר המרבי שהלקוח הגדיר (${shekels(ceiling)})`)
    }
    if (column === sensitive && preferences.risk === 'stable') cons.push('לא מתאים להעדפת הלקוח: יציבות')
    // The checks against the client's wishes and the limits, as for every mix and offer.
    cons.push(...mixBrief(client, column.mix, limits, target, today).mixWarnings.map(text => text.replace(/\.$/, '')))
  }

  // The mix that fits the client's stated preference, among those that keep the client's wishes on indexation and prime.
  const clean = columns.filter(column => !(preferences.avoidIndexed && column.parts.indexed >= 0.5) &&
    !(preferences.limitPrime && column.parts.prime > 100 / 3 + 1e-9))
  const pool = clean.length ? clean : columns
  const rank = (value: (column: (typeof columns)[number]) => number) =>
    new Map([...pool].sort((a, b) => value(a) - value(b)).map((column, index) => [column.id, index]))
  const byTotal = rank(column => column.summary.total)
  const byRise = rank(rise)
  const fit = !several || !preferences.risk ? undefined
    : [...pool].sort((a, b) => preferences.risk === 'stable' ? rise(a) - rise(b) || a.summary.total - b.summary.total
      : preferences.risk === 'saving' ? a.summary.total - b.summary.total
        : (byTotal.get(a.id)! + byRise.get(a.id)!) - (byTotal.get(b.id)! + byRise.get(b.id)!) || a.summary.total - b.summary.total)[0]

  const label = (column?: { id: string; name: string }) => column && { id: column.id, name: column.name }
  return {
    columns: columns.map((column): MixColumn => ({
      id: column.id, name: column.name, summary: column.summary, stress: column.stress,
      parts: column.parts, tracks: column.tracks, pros: column.pros, cons: column.cons,
    })),
    leaders: { cheapest: label(cheapest), lowestFirst: label(lowestFirst), stablest: label(stablest), sensitive: label(sensitive) },
    fit: fit && { id: fit.id, name: fit.name, risk: preferences.risk! },
    stress,
  }
}
