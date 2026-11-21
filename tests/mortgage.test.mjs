import assert from 'node:assert/strict'
import { test } from 'node:test'
import { annuity, equalPrincipal, financing, primeRate, repaymentCapacity } from '../src/calculations/mortgage.ts'

test('financing uses bank-recognized value and separates expenses', () => {
  assert.deepEqual(financing(1_015_000, 1_015_000, 761_250, 0), {
    ltv: 75, purchaseEquity: 253_750, totalEquity: 253_750,
  })
  assert.deepEqual(financing(1_015_000, 1_000_000, 750_000, 25_000), {
    ltv: 75, purchaseEquity: 265_000, totalEquity: 290_000,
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
