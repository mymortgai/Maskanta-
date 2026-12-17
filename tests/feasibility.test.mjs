import assert from 'node:assert/strict'
import { test } from 'node:test'
import { borrowerIncome, feasibility, loansTotal, monthsLeft } from '../src/calculations/clientInput.ts'
import { blankClient, validCrm } from '../src/storage/crm.ts'

const limits = { sole: 75, replacement: 70, investment: 50, pti: 50, months: 360, source: 'test', date: '2026-06-30' }

function readyClient() {
  const client = blankClient('דנה')
  client.price = '1400000'
  client.loan = '750000'
  client.application = { propertyType: 'sole', equity: '650000', creditHistory: 'clean' }
  client.borrowers[0] = { ...client.borrowers[0], income: '20000', commitments: '2000', birthDate: '1990-05-01' }
  return client
}

test('feasibility compares financing with the limit for the property type', () => {
  const result = feasibility(readyClient(), limits, 40, '2026-12-17')
  assert.equal(result.ltvLimit, 75)
  assert.equal(result.ltvOver, false)
  assert.equal(result.maxLoan, 1050000)
  assert.equal(result.maxPayment, 9000)
  assert.equal(result.targetPayment, 7200)
  assert.deepEqual(result.ages, [{ name: 'דנה', age: 36, ageAtEnd: 66 }])
  assert.deepEqual(result.missing, [])

  const investment = readyClient()
  investment.application.propertyType = 'investment'
  const over = feasibility(investment, limits, undefined, '2026-12-17')
  assert.equal(over.ltvOver, true)
  assert.equal(over.maxLoan, 700000)
})

test('feasibility uses the lower of price and recognized value, and lists what is missing', () => {
  const client = readyClient()
  client.recognizedValue = '1000000'
  assert.equal(feasibility(client, limits, undefined, '2026-12-17').maxLoan, 750000)
  const empty = blankClient('חדש')
  assert.deepEqual(feasibility(empty, limits, undefined, '2026-12-17').missing, [
    'סוג הנכס', 'מחיר הרכישה', 'סכום ההלוואה', 'הון עצמי', 'הכנסות לכל הלווים', 'התחייבויות לכל הלווים',
    'תאריך לידה לכל הלווים', 'היסטוריית אשראי',
  ])
})

test('a self-employed borrower can use the average of two tax assessments', () => {
  const borrower = { name: '', income: '5000', employment: 'self', commitments: '', assessments: ['240000', '180000'], useAssessmentAverage: true }
  assert.equal(borrowerIncome(borrower), 17500)
  assert.equal(borrowerIncome({ ...borrower, assessments: ['120000', ''] }), 10000)
  assert.equal(borrowerIncome({ ...borrower, employment: 'salaried' }), 5000)
})

test('existing loans add up to the monthly commitments and count months left', () => {
  assert.equal(loansTotal([{ kind: 'רכב', monthly: '1200' }, { kind: 'אישית', monthly: '' }, { kind: '', monthly: '800' }]), '2000')
  assert.equal(monthsLeft('2027-06-17', '2026-12-17'), 6)
  assert.equal(monthsLeft('2027-06-16', '2026-12-17'), 5)
  assert.equal(monthsLeft(undefined, '2026-12-17'), undefined)
})

test('stored cases accept the feasibility fields and reject bad ones', () => {
  const client = readyClient()
  client.application.creditNotes = 'הערה'
  client.borrowers[0].loans = [{ kind: 'רכב', monthly: '1200', ends: '2028-01-01' }]
  client.borrowers[0].assessments = ['240000', '']
  client.borrowers[0].useAssessmentAverage = false
  const crm = { clients: [client], meetings: [], tasks: [], proposals: [] }
  assert.equal(validCrm(crm), true)
  for (const broken of [
    { application: { ...client.application, propertyType: 'castle' } },
    { application: { ...client.application, creditHistory: 'maybe' } },
    { borrowers: [{ ...client.borrowers[0], birthDate: '1990-13-01' }] },
    { borrowers: [{ ...client.borrowers[0], loans: [{ kind: 'רכב', monthly: '-5' }] }] },
    { borrowers: [{ ...client.borrowers[0], assessments: ['1'] }] },
  ]) assert.equal(validCrm({ ...crm, clients: [{ ...client, ...broken }] }), false)
})
