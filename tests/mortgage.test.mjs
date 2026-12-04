import assert from 'node:assert/strict'
import { test } from 'node:test'
import { anchorRate, annuity, convertAnnualRate, equalPrincipal, familyCashFlow, financing, primeRate, rateStress, repaymentCapacity } from '../src/calculations/mortgage.ts'

test('financing uses the lower of price and recognized value and separates expenses', () => {
  assert.deepEqual(financing(1_015_000, 1_015_000, 761_250, 0), {
    base: 1_015_000, ltv: 75, purchaseEquity: 253_750, totalEquity: 253_750,
  })
  assert.deepEqual(financing(1_015_000, 1_000_000, 750_000, 25_000), {
    base: 1_000_000, ltv: 75, purchaseEquity: 265_000, totalEquity: 290_000,
  })
  // An appraisal above the price must not raise the financing base.
  assert.deepEqual(financing(1_000_000, 1_200_000, 750_000, 0), {
    base: 1_000_000, ltv: 75, purchaseEquity: 250_000, totalEquity: 250_000,
  })
  assert.throws(() => financing(100, 0, 0, 0), RangeError)
})

test('repayment ratio uses recognized income less commitments', () => {
  const result = repaymentCapacity(10_440, 1_000, 3_744)
  assert.equal(result.disposable, 9_440)
  assert.equal(result.pti.toFixed(2), '39.66')
  assert.throws(() => repaymentCapacity(1_000, 1_000, 0), RangeError)
})

test('prime rate applies the standard spread and a signed track margin', () => {
  assert.deepEqual(primeRate(4.5, -0.75), { prime: 6, trackRate: 5.25 })
})

test('annuity matches the acceptance example and handles zero interest', () => {
  assert.equal(annuity(761_250, 5, 360).payment.toFixed(2), '4086.55')
  assert.deepEqual(annuity(1_200, 0, 12), { payment: 100, total: 1_200, interest: 0 })
  assert.deepEqual(annuity(0, 5, 12), { payment: 0, total: 0, interest: 0 })
  for (const months of [0, 1.5, 361]) assert.throws(() => annuity(100, 5, months), RangeError)
})

test('equal principal charges interest on the opening balance', () => {
  assert.deepEqual(equalPrincipal(1_200, 12, 3), {
    monthlyPrincipal: 400, firstPayment: 412, lastPayment: 404, interest: 24, total: 1_224,
  })
  assert.equal(equalPrincipal(1_200, 0, 3).interest, 0)
})

test('annual nominal and effective rates round-trip across monthly compounding', () => {
  const result = convertAnnualRate(12, 12, 'nominal')
  assert.equal(result.periodic, 1)
  assert.equal(result.effective.toFixed(4), '12.6825')
  const reverse = convertAnnualRate(result.effective, 12, 'effective')
  assert.equal(reverse.nominal.toFixed(4), '12.0000')
  assert.equal(convertAnnualRate(0, 365, 'nominal').effective, 0)
})

test('anchor margin and rate stress use the entered values', () => {
  assert.equal(anchorRate(4.5, -0.75), 3.75)
  const result = rateStress(120_000, 0, 5, 120, 11_000, 1_000)
  assert.equal(result.base, 1000)
  assert.equal(result.basePti, 10)
  assert.ok(result.stressed > result.base && result.stressedPti > result.basePti)
  assert.throws(() => rateStress(120_000, 5, 4, 120, 11_000, 1_000), RangeError)
})

test('family cash flow can differ from bank-recognized disposable income', () => {
  assert.deepEqual(familyCashFlow(12500, 11000, 3744), { before: 1500, after: -2244 })
  assert.equal(repaymentCapacity(10440, 1000, 3744).disposable, 9440)
})
