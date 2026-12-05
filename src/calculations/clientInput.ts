import type { Borrower, Client } from '../storage/crm.ts'
import { groupDigits } from './display.ts'

function knownAmount(value: string): number | undefined {
  if (!value.trim()) return
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : undefined
}

function total(values: (number | undefined)[]) {
  if (values.length === 0 || values.some(value => value === undefined)) return
  return values.reduce<number>((sum, value) => sum + (value ?? 0), 0)
}

export const financingValue = (client: Client) => client.recognizedValue || client.price

export function borrowerIncome(borrower: Borrower) {
  const base = borrower.usePayslipAverage
    ? total((borrower.payslips ?? []).map(knownAmount))
    : knownAmount(borrower.income)
  if (base === undefined) return
  const primary = borrower.usePayslipAverage ? base / 3 : base
  const extras = (borrower.additionalIncome ?? []).filter(item => item.source.trim() || item.amount !== '')
  return total([primary, ...extras.map(item => knownAmount(item.amount))])
}

export function applicationSummary(client: Client) {
  const income = total(client.borrowers.map(borrowerIncome))
  const commitments = total(client.borrowers.map(borrower => knownAmount(borrower.commitments)))
  const loan = knownAmount(client.loan)
  const value = knownAmount(financingValue(client))
  return {
    income,
    commitments,
    available: income !== undefined && commitments !== undefined ? income - commitments : undefined,
    financingRatio: loan !== undefined && value ? loan / value * 100 : undefined,
  }
}

function calculatorTotal(values: (number | undefined)[]) {
  const known = values.filter((value): value is number => value !== undefined && value > 0)
  return known.length ? String(Number(known.reduce((sum, value) => sum + value, 0).toFixed(2))) : ''
}

// Starting values for a calculator opened from a client's case.
export function clientInput(client: Client, fields: readonly string[]) {
  const known: Record<string, string> = {
    price: client.price, recognized: financingValue(client), loan: client.loan, principal: client.loan,
    income: calculatorTotal(client.borrowers.map(borrowerIncome)),
    commitments: calculatorTotal(client.borrowers.map(borrower => knownAmount(borrower.commitments))),
  }
  return Object.fromEntries(fields.flatMap(key => known[key] ? [[key, groupDigits(known[key])]] : []))
}
