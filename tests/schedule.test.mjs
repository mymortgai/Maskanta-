import assert from 'node:assert/strict'
import { test } from 'node:test'
import { balanceOnDate, buildSchedule, buildMix } from '../src/calculations/schedule.ts'

const base = { annualIndex: 0, rateChange: 0, changeMonth: 1 }
const track = {
  type: 'fixed', amount: 1200, months: 3, annualRate: 12, repayment: 'equal',
  grace: 'none', graceMonths: 0, resetMonths: 60,
}
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.000001, `${actual} ≠ ${expected}`)

test('equal principal splits each payment and leaves zero balance', () => {
  const rows = buildSchedule(track, base)
  assert.deepEqual(rows.map(row => row.payment), [412, 408, 404])
  assert.deepEqual(rows.map(row => row.balance), [800, 400, 0])
})

test('annuity agrees with the reference first payment and balances the final payment', () => {
  const mix = buildMix([{ ...track, amount: 761250, months: 360, annualRate: 5, repayment: 'annuity' }], base)
  assert.equal(mix.first.toFixed(2), '4086.55')
  assert.equal(mix.rows.at(-1).balance, 0)
  close(mix.total, 761250 + mix.interest)
})

test('index is applied before interest with an effective monthly factor', () => {
  const annualIndex = (1.01 ** 12 - 1) * 100
  const rows = buildSchedule({ ...track, type: 'indexed', repayment: 'balloon' }, { ...base, annualIndex })
  close(rows[0].index, 12)
  close(rows[0].interest, 12.12)
  close(rows.at(-1).principal, 1200 * 1.01 ** 3)
  assert.equal(rows.at(-1).balance, 0)
})

test('periodic rate changes wait for the reset and leave fixed tracks unchanged', () => {
  const scenario = { ...base, changeMonth: 2, rateChange: 12 }
  const rows = buildSchedule({ ...track, type: 'variable', repayment: 'balloon', resetMonths: 2 }, scenario)
  assert.deepEqual(rows.map(row => row.interest), [12, 12, 24])
  assert.deepEqual(buildSchedule(track, scenario), buildSchedule(track, base))
})

test('full grace capitalizes unpaid interest and partial grace pays it', () => {
  const full = buildMix([{ ...track, grace: 'full', graceMonths: 1 }], base)
  assert.equal(full.rows[0].payment, 0)
  assert.equal(full.rows[0].balance, 1212)
  close(full.total, 1200 + full.interest)
  const partial = buildSchedule({ ...track, grace: 'interest', graceMonths: 1 }, base)
  assert.equal(partial[0].payment, 12)
  assert.equal(partial[0].balance, 1200)
})

test('mixed durations reconcile paid principal to loan, index and capitalized interest', () => {
  const mix = buildMix([
    { ...track, type: 'indexed', months: 120, grace: 'full', graceMonths: 8, repayment: 'annuity' },
    { ...track, type: 'prime', months: 36, annualRate: 5, repayment: 'balloon' },
  ], { annualIndex: 3, rateChange: 2, changeMonth: 13 })
  assert.equal(mix.rows.length, 120)
  assert.equal(mix.rows.at(-1).balance, 0)
  close(mix.total, 2400 + mix.index + mix.interest)
  assert.ok(mix.peak > mix.first)
})

test('invalid scenario and grace inputs are rejected', () => {
  assert.throws(() => buildSchedule({ ...track, grace: 'full', graceMonths: 3 }, base), RangeError)
  assert.throws(() => buildSchedule(track, { ...base, annualIndex: -100 }), RangeError)
  assert.throws(() => buildSchedule({ ...track, type: 'prime' }, { ...base, rateChange: -13 }), RangeError)
})

test('balance lookup includes payments made by the requested date', () => {
  const rows = buildSchedule(track, base)
  assert.deepEqual(balanceOnDate(rows, 1200, '2028-01-31', '2028-01-30'), { balance: 1200, paymentsMade: 0 })
  assert.deepEqual(balanceOnDate(rows, 1200, '2028-01-31', '2028-02-28'), { balance: 800, paymentsMade: 1 })
  assert.deepEqual(balanceOnDate(rows, 1200, '2028-01-31', '2028-02-29'), { balance: 400, paymentsMade: 2 })
  assert.deepEqual(balanceOnDate(rows, 1200, '2028-01-31', '2028-04-01'), { balance: 0, paymentsMade: 3 })
})
