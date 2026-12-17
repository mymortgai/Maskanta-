// Data for the client report: the requested mix track by track, and the received offers side by side.
import { readNumber, readTrack, summarizeMix } from './mixInput.ts'
import { financingValue } from './clientInput.ts'
import { financing } from './mortgage.ts'
import { trackTypes } from './schedule.ts'
import { requestedMix, type Client, type Crm, type Proposal } from '../storage/crm.ts'
import { offerColumns, offerSavings, rateRows } from './offerComparison.ts'

export const repaymentLabels = { annuity: 'שפיצר', equal: 'קרן שווה', balloon: 'בלון' } as const

export type ReportTrack = { type: string; amount: number; share: number; rate: number; months: number; repayment: string }
export type ReportColumn = ReturnType<typeof offerColumns>[number]

export function reportTracks(mix: NonNullable<Proposal['mix']>): ReportTrack[] {
  const total = readNumber(mix.total)
  return mix.tracks.map(draft => {
    const track = readTrack(draft, total)
    return { type: trackTypes[track.type], amount: track.amount, share: track.amount / total * 100,
      rate: track.annualRate, months: track.months, repayment: repaymentLabels[track.repayment] }
  })
}

export function caseReport(client: Client, crm: Crm) {
  const requested = requestedMix(crm, client.id)
  const summary = requested?.mix && summarizeMix(requested.mix)
  const offers: ReportColumn[] = offerColumns(undefined, crm.proposals
    .filter(item => item.clientId === client.id && item.bank && (item.status === 'received' || item.status === 'chosen')))
  // The rates table sets the requested mix beside the offers, so the client sees where each bank moved.
  const rateColumns = offerColumns(requested, crm.proposals
    .filter(item => item.clientId === client.id && item.bank && (item.status === 'received' || item.status === 'chosen')))
  const price = Number(client.price)
  const loan = Number(client.loan)
  const recognized = Number(financingValue(client))
  const chosenColumn = offers.find(column => column.chosen)
  const chosenOffer = crm.proposals.find(item => item.clientId === client.id && item.bank && item.status === 'chosen')
  return {
    chosen: chosenColumn && { column: chosenColumn, savings: offerSavings(offers, chosenOffer?.history) },
    requested: requested?.mix && summary ? { tracks: reportTracks(requested.mix), summary, index: readNumber(requested.mix.index) || 0 } : undefined,
    offers,
    rates: rateColumns.length > 1 ? { columns: rateColumns, rows: rateRows(rateColumns) } : undefined,
    ltv: [price, recognized, loan].every(Number.isFinite) && price >= 0 && recognized > 0 && loan > 0
      ? financing(price, recognized, loan, 0).ltv
      : undefined,
  }
}
