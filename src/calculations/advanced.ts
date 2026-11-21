import { annuity } from './mortgage.ts'

type Offer = { rate: number; months: number; fees: number }

export function compareOffers(principal: number, first: Offer, second: Offer) {
  const a = annuity(principal, first.rate, first.months)
  const b = annuity(principal, second.rate, second.months)
  const totalA = a.total + first.fees
  const totalB = b.total + second.fees
  return { paymentA: a.payment, paymentB: b.payment, totalA, totalB, difference: totalA - totalB }
}

export function earlyRepayment(principal: number, rate: number, months: number, prepaid: number, fee: number) {
  if (prepaid <= 0 || prepaid > principal) throw new RangeError('סכום הפירעון חייב להיות חיובי ועד יתרת הקרן.')
  const current = annuity(principal, rate, months)
  const balance = principal - prepaid
  const reduced = annuity(balance, rate, months)
  const monthly = rate / 1200
  const exact = balance === 0 ? 0 : monthly === 0 ? balance / current.payment
    : -Math.log1p(-balance * monthly / current.payment) / Math.log1p(monthly)
  const shortenedMonths = Math.max(0, Math.min(months, Math.ceil(exact - 1e-10)))
  let outstanding = balance
  let shortenedTotal = 0
  for (let month = 1; month <= shortenedMonths; month++) {
    const due = outstanding * (1 + monthly)
    const payment = month === shortenedMonths ? due : Math.min(current.payment, due)
    outstanding = due - payment
    shortenedTotal += payment
  }
  return {
    balance, currentPayment: current.payment, reducedPayment: reduced.payment, shortenedMonths,
    shorterSaving: current.total - (prepaid + fee + shortenedTotal),
    lowerPaymentSaving: current.total - (prepaid + fee + reduced.total),
  }
}

export function bridgeLoan(purchase: number, costs: number, equity: number, mortgage: number,
  proceeds: number, saleBalance: number, saleCosts: number, rate: number, months: number, fees: number) {
  const amount = Math.max(0, purchase + costs - equity - mortgage)
  const netSale = proceeds - saleBalance - saleCosts
  const interestPayment = amount * (rate / 1200)
  const totalInterest = interestPayment * months
  return {
    amount, netSale, interestPayment, totalInterest,
    lastPayment: amount + interestPayment, saleShortfall: amount > 0 ? Math.max(0, amount - netSale) : 0,
    cost: totalInterest + fees,
  }
}
