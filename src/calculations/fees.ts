import type { Client, Fee, FeeKind, FeeStatus } from '../storage/crm.ts'

export type IncomePeriod = 'month' | 'year' | 'all'
export const incomePeriodLabels: Record<IncomePeriod, string> = { month: 'החודש', year: 'השנה', all: 'הכול' }

export type FeeTotal = { count: number; amount: number }
export type IncomeSummary = {
  expected: FeeTotal; pending: FeeTotal; received: FeeTotal; lost: FeeTotal
  byKind: Record<FeeKind, { expected: number; pending: number; received: number }>
}

const amountOf = (value?: string) => Number(value) || 0

/** A closed case's fee that was still expected now waits for payment. */
export function feeStatus(client: Pick<Client, 'stage' | 'fee'>): FeeStatus | undefined {
  const status = client.fee?.status
  return status === 'expected' && client.stage === 'closed' ? 'pending' : status
}

/** The fee's amount: what was received once it was, otherwise the agreed amount. */
export function feeAmount(fee: Fee) {
  return fee.status === 'received' ? amountOf(fee.receivedAmount || fee.amount) : amountOf(fee.amount)
}

/** Whether to ask, once the case closed, if the fee arrived. */
export function asksFeeOutcome(client: Pick<Client, 'stage' | 'fee'>) {
  return client.stage === 'closed' && client.fee?.status === 'expected'
}

export function inPeriod(date: string | undefined, period: IncomePeriod, today: string) {
  if (period === 'all') return true
  if (!date) return false
  return date.slice(0, period === 'month' ? 7 : 4) === today.slice(0, period === 'month' ? 7 : 4)
}

/**
 * Totals of the advisor's fees. Expected and pending fees count whatever the period; received fees and
 * fees that will not be paid count in the period they were settled.
 */
export function incomeSummary(clients: Pick<Client, 'stage' | 'fee'>[], period: IncomePeriod, today: string): IncomeSummary {
  const total = (): FeeTotal => ({ count: 0, amount: 0 })
  const summary: IncomeSummary = {
    expected: total(), pending: total(), received: total(), lost: total(),
    byKind: { shared: { expected: 0, pending: 0, received: 0 }, own: { expected: 0, pending: 0, received: 0 } },
  }
  for (const client of clients) {
    const fee = client.fee
    const status = feeStatus(client)
    if (!fee || !status) continue
    if ((status === 'received' || status === 'lost') && !inPeriod(fee.settledAt, period, today)) continue
    const amount = feeAmount(fee)
    summary[status].count += 1
    summary[status].amount += amount
    if (status !== 'lost') summary.byKind[fee.kind][status] += amount
  }
  return summary
}
