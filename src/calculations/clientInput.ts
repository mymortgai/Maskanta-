import type { Client } from '../storage/crm.ts'
import { groupDigits } from './display.ts'

const total = (values: string[]) => {
  const numbers = values.map(Number).filter(value => Number.isFinite(value) && value > 0)
  return numbers.length ? String(numbers.reduce((sum, value) => sum + value, 0)) : ''
}

export const financingValue = (client: Client) => client.recognizedValue || client.price

// Starting values for a calculator opened from a client's case: the deal amounts and the borrowers' combined income.
export function clientInput(client: Client, fields: readonly string[]) {
  const known: Record<string, string> = {
    price: client.price, recognized: financingValue(client), loan: client.loan, principal: client.loan,
    income: total(client.borrowers.map(borrower => borrower.income)),
    commitments: total(client.borrowers.map(borrower => borrower.commitments)),
  }
  return Object.fromEntries(fields.flatMap(key => known[key] ? [[key, groupDigits(known[key])]] : []))
}
