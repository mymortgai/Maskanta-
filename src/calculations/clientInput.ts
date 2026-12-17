import { yearsSince, type Borrower, type Client, type ExistingLoan } from '../storage/crm.ts'
import { dealTypes, type Limits } from '../storage/preferences.ts'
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

// Monthly income from the tax assessments that were entered: their average, divided by 12.
export function assessmentMonthly(borrower: Borrower) {
  const known = (borrower.assessments ?? []).map(knownAmount).filter((value): value is number => value !== undefined)
  return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length / 12 : undefined
}

const usesAssessments = (borrower: Borrower) => borrower.employment === 'self' && borrower.useAssessmentAverage === true

export function primaryIncomeSource(borrower: Borrower) {
  return usesAssessments(borrower) ? 'assessments' : borrower.usePayslipAverage ? 'payslips' : 'manual'
}

export function borrowerIncome(borrower: Borrower) {
  const source = primaryIncomeSource(borrower)
  const payslips = source === 'payslips' ? total((borrower.payslips ?? []).map(knownAmount)) : undefined
  const primary = source === 'assessments' ? assessmentMonthly(borrower)
    : source === 'payslips' ? payslips === undefined ? undefined : payslips / 3
      : knownAmount(borrower.income)
  if (primary === undefined) return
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

/** The monthly commitments a list of existing loans adds up to, as the case stores them. */
export function loansTotal(loans: ExistingLoan[]) {
  return String(loans.reduce((sum, loan) => sum + (knownAmount(loan.monthly) ?? 0), 0))
}

/** Whole months until a loan ends, or undefined without an end date. Negative once it has ended. */
export function monthsLeft(ends: string | undefined, today: string) {
  if (!ends) return
  const [y, m, d] = ends.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  return (y - ty) * 12 + (m - tm) - (d < td ? 1 : 0)
}

/**
 * What supporting guarantors add to the income available for repayment: each one's net income less
 * their own monthly commitments, never below zero. Regular guarantors only sign, so they add nothing.
 */
export function guarantorSupport(client: Client) {
  const supporting = (client.guarantors ?? []).filter(guarantor => guarantor.kind === 'supporting')
  const parts = supporting.map(guarantor => {
    const income = borrowerIncome(guarantor)
    const commitments = knownAmount(guarantor.commitments)
    return income === undefined || commitments === undefined ? undefined : Math.max(0, income - commitments)
  })
  return { count: supporting.length, amount: supporting.length ? total(parts) : undefined }
}

export type Feasibility = ReturnType<typeof feasibility>

// What the case's data says about the mortgage it asks for, against Directive 329's limits.
export function feasibility(client: Client, limits: Limits | undefined, target: number | undefined, today: string) {
  const application = client.application ?? {}
  const summary = applicationSummary(client)
  const price = knownAmount(client.price)
  const recognized = knownAmount(client.recognizedValue ?? '')
  const loan = knownAmount(client.loan)
  // Directive 329 measures financing against the lower of the purchase price and the appraisal.
  const base = price && recognized ? Math.min(price, recognized) : recognized || price || undefined
  const type = application.propertyType
  const ltvLimit = type ? limits?.[type] : undefined
  const ltv = loan !== undefined && base ? loan / base * 100 : undefined
  const ptiLimit = limits?.pti
  const ownDisposable = summary.income !== undefined && summary.commitments !== undefined ? summary.income - summary.commitments : undefined
  const support = guarantorSupport(client)
  const disposable = ownDisposable === undefined ? undefined : ownDisposable + (support.amount ?? 0)
  const paymentAt = (share: number | undefined, base = disposable) =>
    base !== undefined && base > 0 && share !== undefined ? base * share / 100 : undefined
  const months = limits?.months ?? 360
  const ages = client.borrowers.map((borrower, index) => {
    const age = yearsSince(borrower.birthDate, today)
    return { name: borrower.name || `לווה ${index + 1}`, age, ageAtEnd: age === undefined ? undefined : age + Math.ceil(months / 12) }
  })
  const missing = [
    !type && 'סוג הנכס',
    price === undefined && recognized === undefined && 'מחיר הרכישה',
    loan === undefined && 'סכום ההלוואה',
    !application.equity && 'הון עצמי',
    summary.income === undefined && 'הכנסות לכל הלווים',
    summary.commitments === undefined && 'התחייבויות לכל הלווים',
    ages.some(item => item.age === undefined) && 'תאריך לידה לכל הלווים',
    !application.creditHistory && 'היסטוריית אשראי',
    support.count > 0 && support.amount === undefined && 'הכנסות והתחייבויות של הערב התומך',
  ].filter((item): item is string => Boolean(item))
  return {
    propertyType: type && dealTypes[type],
    base, ltv, ltvLimit,
    ltvOver: ltv !== undefined && ltvLimit !== undefined && ltv - ltvLimit > 1e-9,
    maxLoan: base && ltvLimit !== undefined ? Math.floor(base * ltvLimit / 100) : undefined,
    disposable, ptiLimit,
    maxPayment: paymentAt(ptiLimit),
    targetPayment: paymentAt(target),
    // With a supporting guarantor, the same figures for the borrowers alone.
    support: support.count > 0 ? {
      count: support.count, amount: support.amount, ownDisposable,
      ownMaxPayment: paymentAt(ptiLimit, ownDisposable),
    } : undefined,
    termYears: Math.ceil(months / 12),
    ages,
    credit: application.creditHistory,
    missing,
  }
}
