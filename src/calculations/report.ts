// Data for the client report: the requested mix track by track, and the received offers side by side.
import { readNumber, readTrack, summarizeMix } from './mixInput.ts'
import { financingValue } from './clientInput.ts'
import { financing } from './mortgage.ts'
import { trackTypes } from './schedule.ts'
import { requestedMix, type Client, type Crm, type Proposal } from '../storage/crm.ts'

export const repaymentLabels = { annuity: 'שפיצר', equal: 'קרן שווה', balloon: 'בלון' } as const

export type ReportTrack = { type: string; amount: number; share: number; rate: number; months: number; repayment: string }
export type ReportColumn = { id: string; bank: string; chosen: boolean; validUntil?: string; summary: NonNullable<ReturnType<typeof summarizeMix>> }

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
  const offers: ReportColumn[] = crm.proposals
    .filter(item => item.clientId === client.id && item.bank && (item.status === 'received' || item.status === 'chosen'))
    .flatMap(item => {
      const result = item.mix && summarizeMix(item.mix)
      return result ? [{ id: item.id, bank: item.bank, chosen: item.status === 'chosen', validUntil: item.validUntil, summary: result }] : []
    })
  const price = Number(client.price)
  const loan = Number(client.loan)
  const recognized = Number(financingValue(client))
  return {
    requested: requested?.mix && summary ? { tracks: reportTracks(requested.mix), summary, index: readNumber(requested.mix.index) || 0 } : undefined,
    offers,
    ltv: [price, recognized, loan].every(Number.isFinite) && price >= 0 && recognized > 0 && loan > 0
      ? financing(price, recognized, loan, 0).ltv
      : undefined,
  }
}
