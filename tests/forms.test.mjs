import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculators } from '../src/catalog.ts'
import { forms, validate } from '../src/calculations/forms/index.ts'
import { readVault } from '../src/storage/cases.ts'

const run = (id, input) => {
  const { values, errors } = validate(forms[id], input)
  assert.deepEqual(errors, {})
  return forms[id].calculate(values)
}
const value = (result, label) => {
  const row = result.results.find(item => item.label === label)
  assert.ok(row, `missing result ${label}`)
  return row.value
}

test('every catalog calculator has a form and can be stored in a backup', () => {
  for (const item of calculators) {
    assert.ok(forms[item.id], `missing form for ${item.id}`)
    readVault({ version: 1, entries: [{ id: item.id, title: item.name, updated: 1,
      data: { kind: 'calculator', calculator: item.id, input: {} } }] })
  }
  assert.deepEqual(Object.keys(forms).sort(), calculators.map(item => item.id).sort())
})

test('field keys are unique and storable within each form', () => {
  for (const [id, form] of Object.entries(forms)) {
    const keys = form.fields.map(field => field.key)
    assert.equal(new Set(keys).size, keys.length, id)
    assert.ok(keys.length <= 20, id)
    for (const key of keys) assert.match(key, /^[a-zA-Z][a-zA-Z0-9]*$/, id)
  }
})

test('validation accepts grouped thousands and rejects malformed or out-of-range input', () => {
  const form = forms.annuity
  assert.deepEqual(validate(form, { principal: '1,200,000.5', annualRate: '4', months: '360' }).values,
    { principal: 1_200_000.5, annualRate: 4, months: 360 })
  const { errors } = validate(form, { principal: '12,00', annualRate: '-1', months: '361' })
  assert.deepEqual(Object.keys(errors).sort(), ['annualRate', 'months', 'principal'])
  assert.equal(validate(form, { principal: '', annualRate: '4', months: '12' }).errors.principal, 'יש להזין ערך.')
  assert.ok(validate(forms['anchor-rate'], { anchor: '4', margin: '-0.5' }).values.margin === -0.5)
  assert.ok(validate(forms.financing, { price: '1', recognized: '0', loan: '0' }).errors.recognized)
  assert.ok(validate(forms.income, { income: '1', commitments: '0', payment: '1', target: '101' }).errors.target)
  assert.ok(validate(forms['effective-rate'], { periods: '366', nominal: '5' }).errors.periods)
})

test('financing applies the limit to the lower of price and appraisal', () => {
  const result = run('financing', { price: '1,000,000', recognized: '1,200,000', loan: '750,000', limit: '75', legal: '10,000' })
  assert.equal(value(result, 'יחס מימון (LTV)'), 75)
  assert.equal(value(result, 'בסיס לחישוב יחס המימון'), 1_000_000)
  assert.equal(value(result, 'מימון מרבי לפי המגבלה שהוזנה'), 750_000)
  assert.equal(value(result, 'הון עצמי כולל הוצאות'), 260_000)
  assert.match(result.warning, /מחיר הנכס/)
  const over = run('financing', { price: '1,000,000', recognized: '1,000,000', loan: '800,000', limit: '75' })
  assert.match(over.warning, /גבוה מהמגבלה/)
})

test('income form reports the ratio, the target payment and requires both family fields', () => {
  const result = run('income', { income: '20,000', commitments: '2,000', payment: '6,000', target: '30' })
  assert.equal(value(result, 'הכנסה פנויה מוכרת'), 18_000)
  assert.equal(value(result, 'החזר חודשי לפי היעד'), 5_400)
  assert.equal(result.repaymentRatio.toFixed(4), (6000 / 18000 * 100).toFixed(4))
  assert.match(result.warning, /היעד/)
  const { values } = validate(forms.income, { income: '1', commitments: '0', payment: '1', familyIncome: '5' })
  assert.throws(() => forms.income.calculate(values), RangeError)
})

test('effective rate form needs exactly one of the two rates', () => {
  const { values } = validate(forms['effective-rate'], { nominal: '5', effective: '5', periods: '12' })
  assert.throws(() => forms['effective-rate'].calculate(values), RangeError)
  const result = run('effective-rate', { nominal: '12', periods: '12' })
  assert.equal(value(result, 'ריבית שנתית אפקטיבית').toFixed(4), '12.6825')
})

test('bank offers expose effective cost and warn on different terms', () => {
  const result = run('bank-offers', { principal: '500,000', rateA: '4', monthsA: '360', feesA: '0',
    rateB: '4.5', monthsB: '180', feesB: '0' })
  assert.ok(value(result, 'עלות שנתית אפקטיבית · א׳') < value(result, 'עלות שנתית אפקטיבית · ב׳'))
  assert.match(result.warning, /התקופות שונות/)
  const same = run('bank-offers', { principal: '500,000', rateA: '4', monthsA: '240', feesA: '0',
    rateB: '4', monthsB: '240', feesB: '3,000' })
  assert.equal(same.warning, undefined)
  assert.equal(value(same, 'הפרש כולל · א׳ פחות ב׳'), -3000)
})

test('early repayment uses an entered fee or estimates the capitalization fee', () => {
  const base = { principal: '400,000', annualRate: '5', months: '240', prepaid: '100,000' }
  const { values } = validate(forms['early-repayment'], base)
  assert.throws(() => forms['early-repayment'].calculate(values), RangeError)
  const entered = run('early-repayment', { ...base, fee: '1,000' })
  assert.equal(entered.warning, undefined)
  const estimated = run('early-repayment', { ...base, averageRate: '3' })
  assert.ok(value(estimated, 'עמלת היוון משוערת') > 0)
  assert.match(estimated.warning, /הערכה/)
  assert.ok(value(estimated, 'חיסכון נטו בקיצור תקופה') < value(entered, 'חיסכון נטו בקיצור תקופה'))
})

test('purchase tax form returns both sole and additional apartment tax', () => {
  const result = run('purchase-tax', { price: '2,000,000' })
  assert.ok(Math.abs(value(result, 'מס רכישה · דירה יחידה') - (2_000_000 - 1_978_745) * 0.035) < 1e-6)
  assert.equal(value(result, 'מס רכישה · דירה נוספת'), 160_000)
})

test('every form calculates its placeholder-like sample without throwing', () => {
  const sample = { price: '1,200,000', recognized: '1,200,000', loan: '800,000', income: '20,000', commitments: '0',
    payment: '5,000', bankRate: '4.5', margin: '0', principal: '500,000', annualRate: '5', months: '240',
    nominal: '5', periods: '12', anchor: '4', baseRate: '4', highRate: '6', oldRate: '5', oldMonths: '240',
    newRate: '4', newMonths: '240', fee: '1,000', otherFees: '0', prepaid: '50,000', purchase: '1,600,000',
    costs: '50,000', equity: '300,000', mortgage: '800,000', proceeds: '1,200,000', saleBalance: '200,000',
    saleCosts: '20,000', fees: '1,000', rateA: '4', monthsA: '240', feesA: '0', rateB: '4.5', monthsB: '240', feesB: '0' }
  for (const [id, form] of Object.entries(forms)) {
    const input = Object.fromEntries(form.fields.filter(field => !field.optional).map(field => [field.key, sample[field.key]]))
    if (id === 'early-repayment') input.fee = '1,000'
    if (id === 'effective-rate') input.nominal = '5'
    const result = run(id, input)
    assert.ok(result.results.length > 0, id)
    for (const row of result.results) assert.ok(Number.isFinite(row.value), `${id}: ${row.label}`)
  }
})
