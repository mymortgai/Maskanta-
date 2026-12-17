import assert from 'node:assert/strict'
import { test } from 'node:test'
import { completion, isCaseSection, sectionsOf, sectionStates } from '../src/calculations/caseSections.ts'
import { blankClient } from '../src/storage/crm.ts'

const byKey = client => Object.fromEntries(sectionStates(client).map(state => [state.key, state]))

test('a new case lists what is missing in each category', () => {
  const client = blankClient('דנה')
  const states = byKey(client)
  assert.deepEqual(states.deal.missing, ['מחיר הרכישה', 'סכום ההלוואה', 'סוג הנכס', 'הון עצמי'])
  assert.equal(states.borrowers.missing.includes('טלפון'), true)
  assert.equal(states.eligibility.optional, true)
  assert.equal(states.handoff, undefined)
  assert.deepEqual(completion(sectionStates(client)), { done: 0, total: 6, percent: 0 })
})

test('categories needed by the current stage are marked', () => {
  const client = blankClient('דנה')
  client.stage = 'feasibility'
  const states = byKey(client)
  assert.equal(states.borrowers.needed, true)
  assert.equal(states.income.needed, true)
  assert.equal(states.mix.needed, false)
  assert.equal(states.eligibility.needed, false)
})

test('filled categories are complete and show their value', () => {
  const client = blankClient('דנה')
  client.phone = '050-0000000'
  client.price = '1400000'
  client.loan = '750000'
  client.application = { propertyType: 'sole', equity: '650000', creditHistory: 'clean' }
  client.borrowers[0] = { ...client.borrowers[0], income: '20000', commitments: '0', birthDate: '1990-05-01',
    loans: [] }
  const states = byKey(client)
  assert.equal(states.borrowers.done, true)
  assert.equal(states.deal.value, '1,400,000 ₪')
  assert.equal(states.income.value, '20,000 ₪ לחודש')
  assert.equal(states.commitments.done, true)
  assert.deepEqual(completion(sectionStates(client)), { done: 4, total: 6, percent: 67 })
})

test('the handoff category appears only for a shared case', () => {
  const client = blankClient('דנה')
  assert.equal(sectionsOf(client).includes('handoff'), false)
  client.handoff = { receivedStage: 'first-meeting', context: '', feeAgreement: '' }
  assert.equal(sectionsOf(client).includes('handoff'), true)
  assert.equal(isCaseSection('handoff'), true)
  assert.equal(isCaseSection('nothing'), false)
})
