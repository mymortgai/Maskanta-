import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bridgeLoan, compareOffers, earlyRepayment } from '../src/calculations/advanced.ts'

test('offer and refinancing totals include fees and handle different terms', () => {
  const result = compareOffers(120000, { rate: 0, months: 120, fees: 0 }, { rate: 0, months: 60, fees: 2000 })
  assert.deepEqual(result, { paymentA: 1000, paymentB: 2000, totalA: 120000, totalB: 122000, difference: -2000 })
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
