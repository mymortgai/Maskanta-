import { annuity } from './mortgage.ts'

export const trackTypes = {
  fixed: 'קל״צ · קבועה לא צמודה',
  indexed: 'ק״צ · קבועה צמודה',
  prime: 'פריים',
  variable: 'משתנה לא צמודה',
  'variable-indexed': 'משתנה צמודה',
} as const

export type TrackType = keyof typeof trackTypes
export type Repayment = 'annuity' | 'equal' | 'balloon'
export type Grace = 'none' | 'interest' | 'full'

export type Track = {
  type: TrackType
  amount: number
  months: number
  annualRate: number
  repayment: Repayment
  grace: Grace
  graceMonths: number
  resetMonths: number
}

export type Scenario = {
  annualIndex: number
  rateChange: number
  changeMonth: number
}

export type Month = {
  month: number
  payment: number
  principal: number
  interest: number
  accruedInterest: number
  index: number
  balance: number
}

export function isIndexed(type: TrackType) {
  return type === 'indexed' || type === 'variable-indexed'
}

export function isVariable(type: TrackType) {
  return type === 'prime' || type === 'variable' || type === 'variable-indexed'
}

const emptyMonth = (month: number): Month => ({
  month, payment: 0, principal: 0, interest: 0, accruedInterest: 0, index: 0, balance: 0,
})

export function buildSchedule(track: Track, scenario: Scenario): Month[] {
  const { amount, months, annualRate, type, repayment, grace, graceMonths } = track
  const resetMonths = type === 'prime' ? 1 : track.resetMonths
  const variable = isVariable(type)
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(months) || months < 1 || months > 360 ||
      !Number.isFinite(annualRate) || annualRate < 0 || annualRate > 100 ||
      !Number.isInteger(graceMonths) || graceMonths < 0 || graceMonths >= months ||
      (variable && (!Number.isInteger(resetMonths) || resetMonths < 1 || resetMonths > 360))) {
    throw new RangeError('יש לבדוק את הסכום, הריבית, התקופה וחודשי הגרייס או עדכון הריבית.')
  }
  if (!Number.isFinite(scenario.annualIndex) || scenario.annualIndex <= -100 || scenario.annualIndex > 100 ||
      !Number.isFinite(scenario.rateChange) || Math.abs(scenario.rateChange) > 100 ||
      !Number.isInteger(scenario.changeMonth) || scenario.changeMonth < 1 || scenario.changeMonth > 360) {
    throw new RangeError('יש לבדוק את הנחות המדד והריבית בתרחיש.')
  }

  const indexRate = isIndexed(type) ? Math.expm1(Math.log1p(scenario.annualIndex / 100) / 12) : 0
  let balance = amount
  let rate = annualRate
  return Array.from({ length: months }, (_, offset) => {
    const month = offset + 1
    const remaining = months - offset
    const index = balance * indexRate
    balance += index
    if (variable && month >= scenario.changeMonth && offset % resetMonths === 0) {
      rate = annualRate + scenario.rateChange
      if (rate < 0 || rate > 100) throw new RangeError('תרחיש הריבית יצר שיעור מחוץ לטווח 0%–100%.')
    }

    const accruedInterest = balance * (rate / 1200)
    let interest = accruedInterest
    let principal = 0
    if (month === months) {
      principal = balance
    } else if (grace !== 'none' && month <= graceMonths) {
      if (grace === 'full') interest = 0
    } else if (repayment === 'annuity') {
      principal = Math.max(0, Math.min(balance, annuity(balance, rate, remaining).payment - interest))
    } else if (repayment === 'equal') {
      principal = balance / remaining
    }

    balance = (balance - principal) + (accruedInterest - interest)
    return { month, payment: principal + interest, principal, interest, accruedInterest, index, balance }
  })
}

export function buildMix(tracks: Track[], scenario: Scenario) {
  const schedules = tracks.map((track, offset) => {
    try {
      return buildSchedule(track, scenario)
    } catch (problem) {
      if (!(problem instanceof RangeError)) throw problem
      throw new RangeError(`מסלול ${offset + 1}: ${problem.message}`, { cause: problem })
    }
  })
  const length = Math.max(0, ...schedules.map(rows => rows.length))
  const rows = Array.from({ length }, (_, offset) => {
    const total = emptyMonth(offset + 1)
    for (const schedule of schedules) {
      const row = schedule[offset]
      if (!row) continue
      total.payment += row.payment
      total.principal += row.principal
      total.interest += row.interest
      total.accruedInterest += row.accruedInterest
      total.index += row.index
      total.balance += row.balance
    }
    return total
  })
  return {
    rows,
    schedules,
    first: rows[0]?.payment ?? 0,
    peak: Math.max(0, ...rows.map(row => row.payment)),
    total: rows.reduce((sum, row) => sum + row.payment, 0),
    interest: rows.reduce((sum, row) => sum + row.accruedInterest, 0),
    index: rows.reduce((sum, row) => sum + row.index, 0),
  }
}

export function balanceOnDate(
  rows: readonly Month[], openingBalance: number, firstPaymentDate: string, asOfDate: string,
) {
  const first = new Date(firstPaymentDate + 'T00:00:00Z')
  const asOf = new Date(asOfDate + 'T00:00:00Z')
  if (!Number.isFinite(first.getTime()) || !Number.isFinite(asOf.getTime())) return undefined
  if (asOf < first) return { balance: openingBalance, paymentsMade: 0 }

  const months = (asOf.getUTCFullYear() - first.getUTCFullYear()) * 12 + asOf.getUTCMonth() - first.getUTCMonth()
  const lastDay = new Date(asOf)
  lastDay.setUTCMonth(asOf.getUTCMonth() + 1, 0)
  const dueDay = Math.min(first.getUTCDate(), lastDay.getUTCDate())
  const paymentsMade = Math.min(rows.length, months + (asOf.getUTCDate() >= dueDay ? 1 : 0))
  return { balance: rows[paymentsMade - 1]?.balance ?? openingBalance, paymentsMade }
}
