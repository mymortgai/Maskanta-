import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bridgeLoan, capitalizationFee, compareOffers, earlyRepayment, effectiveAnnualCost } from '../src/calculations/advanced.ts'
import { annuity } from '../src/calculations/mortgage.ts'

test('offer and refinancing totals include fees and handle different terms', () => {
  const result = compareOffers(120000, { rate: 0, months: 120, fees: 0 }, { rate: 0, months: 60, fees: 2000 })
  const { costA, costB, ...totals } = result
  assert.deepEqual(totals, { paymentA: 1000, paymentB: 2000, totalA: 120000, totalB: 122000, difference: -2000 })
  assert.ok(Math.abs(costA) < 1e-9 && costB > 0)
  const lower = compareOffers(300000, { rate: 5, months: 240, fees: 0 }, { rate: 4, months: 240, fees: 5000 })
  assert.ok(lower.difference > 0 && lower.paymentB < lower.paymentA)
})

test('partial repayment compares a shorter term to a lower payment', () => {
  const zero = earlyRepayment(120000, 0, 120, 20000, 250)
  assert.equal(zero.shortenedMonths, 100)
  assert.equal(zero.reducedPayment.toFixed(2), '833.33')
  assert.equal(zero.shorterSaving, -250)
  const interest = earlyRepayment(120000, 5, 120, 20000, 250)
  assert.ok(interest.shortenedMonths < 120 && interest.shorterSaving > interest.lowerPaymentSaving)
  assert.equal(earlyRepayment(120000, 5, 120, 120000, 250).shortenedMonths, 0)
  assert.throws(() => earlyRepayment(120000, 5, 120, 120001, 0), RangeError)
})

test('bridge separates purchase gap, monthly interest and net sale proceeds', () => {
  const result = bridgeLoan(1600000, 50000, 400000, 900000, 1200000, 850000, 25000, 6, 6, 1200)
  assert.deepEqual(result, { amount: 350000, netSale: 325000, interestPayment: 1750, totalInterest: 10500,
    lastPayment: 351750, saleShortfall: 25000, cost: 11700 })
  assert.equal(bridgeLoan(100, 0, 100, 0, 20, 40, 0, 6, 6, 0).saleShortfall, 0)
})

test('effective annual cost equals the compounded contract rate without fees and rises with fees', () => {
  const loan = annuity(500000, 6, 240)
  assert.equal(effectiveAnnualCost(500000, loan.payment, 240, 0).toFixed(6), ((1.005 ** 12 - 1) * 100).toFixed(6))
  const withFees = effectiveAnnualCost(500000, loan.payment, 240, 5000)
  assert.ok(withFees > 6.17 && withFees < 6.4)
  // The same fee weighs more on a shorter loan.
  const short = annuity(500000, 6, 60)
  assert.ok(effectiveAnnualCost(500000, short.payment, 60, 5000) > withFees)
  assert.throws(() => effectiveAnnualCost(1000, 10, 120, 1000), RangeError)
})

test('offers with different terms are ranked by effective cost, not nominal totals', () => {
  const result = compareOffers(500000, { rate: 4, months: 360, fees: 0 }, { rate: 4.5, months: 180, fees: 0 })
  assert.ok(result.totalA > result.totalB, 'the longer loan pays more in nominal terms')
  assert.ok(result.costA < result.costB, 'but it is cheaper per year')
})

test('capitalization fee is the present-value gain when average rates fell', () => {
  assert.equal(capitalizationFee(100000, 5, 120, 5).toFixed(6), '0.000000')
  assert.equal(capitalizationFee(100000, 5, 120, 6), 0)
  const fee = capitalizationFee(100000, 5, 120, 3)
  const payment = annuity(100000, 5, 120).payment
  const presentValue = payment * (1 - (1 + 0.0025) ** -120) / 0.0025
  assert.equal(fee.toFixed(4), (presentValue - 100000).toFixed(4))
  assert.ok(capitalizationFee(100000, 5, 120, 2) > fee)
  assert.throws(() => capitalizationFee(0, 5, 120, 3), RangeError)
})
