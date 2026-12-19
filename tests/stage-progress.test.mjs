import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sectionStates } from '../src/calculations/caseSections.ts'
import { stageProgress } from '../src/calculations/stageProgress.ts'
import { blankClient } from '../src/storage/crm.ts'

const filled = () => {
  const client = blankClient('דנה')
  client.phone = '050-0000000'
  client.price = '1400000'
  client.loan = '750000'
  client.application = { propertyType: 'sole', equity: '650000', creditHistory: 'clean' }
  client.borrowers[0] = { ...client.borrowers[0], income: '20000', commitments: '0', birthDate: '1990-05-01', loans: [] }
  return client
}
const proposal = (change) => ({ id: Math.random().toString(36), clientId: 'c', bank: '', status: 'waiting', notes: '', updated: 0, ...change })
const byStage = (client, proposals = [], closing = []) =>
  Object.fromEntries(stageProgress(client, sectionStates(client), proposals, closing).map(step => [step.stage, step]))

test('a new case has no stage done, and the first one is current', () => {
  const steps = byStage(blankClient('דנה'))
  assert.equal(steps['first-meeting'].done, false)
  assert.equal(steps['first-meeting'].position, 'current')
  assert.equal(steps.feasibility.position, 'ahead')
})

test('first meeting and feasibility are done by the data, without eligibility', () => {
  const client = filled()
  client.stage = 'feasibility'
  const steps = byStage(client)
  assert.equal(steps['first-meeting'].done, true)
  assert.equal(steps['first-meeting'].position, 'past')
  assert.equal(steps.feasibility.done, true)
  assert.equal(steps.feasibility.sections.find(state => state.key === 'eligibility').done, false)
})

test('later stages are done by mixes, offers and the chosen bank', () => {
  const client = filled()
  assert.equal(byStage(client).mix.done, false)
  client.application.mixPreferences = { desiredPayment: '5000', termYears: 25, risk: 'balanced' }
  const mix = proposal({ selected: true })
  assert.equal(byStage(client, [mix]).mix.done, true)
  const sent = proposal({ bank: 'לאומי' })
  let steps = byStage(client, [mix, sent])
  assert.equal(steps.offers.done, false)
  assert.equal(steps.offers.work[0].detail, 'טרם התקבלה הצעה')
  steps = byStage(client, [mix, { ...sent, status: 'received' }])
  assert.equal(steps.offers.done, true)
  assert.equal(steps.negotiation.done, false)
  steps = byStage(client, [mix, { ...sent, status: 'chosen' }])
  assert.equal(steps.negotiation.done, true)
  assert.equal(steps.negotiation.work[0].detail, 'לאומי')
})

test('final approval follows the closing checklist, and closing needs the payout', () => {
  const client = filled()
  const closing = [{ label: 'אישור עקרוני', done: true }, { label: 'העברת הכסף', done: false }]
  let steps = byStage(client, [], closing)
  assert.equal(steps.approval.done, true)
  assert.equal(steps.closed.done, false)
  client.stage = 'closed'
  steps = byStage(client, [], [closing[0], { label: 'העברת הכסף', done: true }])
  assert.equal(steps.closed.done, true)
})
