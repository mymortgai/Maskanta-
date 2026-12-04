import assert from 'node:assert/strict'
import { test } from 'node:test'
import { purchaseTax, purchaseTaxTable } from '../src/calculations/tax.ts'

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`)
const sole = price => purchaseTax(price, purchaseTaxTable.sole).tax
const additional = price => purchaseTax(price, purchaseTaxTable.additional).tax

test('a sole apartment is exempt up to the first bracket', () => {
  assert.equal(sole(0), 0)
  assert.equal(sole(1_978_745), 0)
})

test('sole apartment tax is charged per bracket', () => {
  assert.equal(sole(2_347_040), (2_347_040 - 1_978_745) * 0.035)
  const first = (2_347_040 - 1_978_745) * 0.035
  near(sole(2_500_000), first + (2_500_000 - 2_347_040) * 0.05)
  const upTo6m = first + (6_055_070 - 2_347_040) * 0.05
  near(sole(7_000_000), upTo6m + (7_000_000 - 6_055_070) * 0.08)
  const upTo20m = upTo6m + (20_183_565 - 6_055_070) * 0.08
  near(sole(25_000_000), upTo20m + (25_000_000 - 20_183_565) * 0.1)
})

test('an additional apartment pays 8% and then 10%', () => {
  assert.equal(additional(1_000_000), 80_000)
  near(additional(7_000_000), 6_055_070 * 0.08 + (7_000_000 - 6_055_070) * 0.1)
  assert.equal(purchaseTax(1_000_000, purchaseTaxTable.additional).effectiveRate, 8)
})

test('negative prices are rejected', () => {
  assert.throws(() => sole(-1), RangeError)
})
