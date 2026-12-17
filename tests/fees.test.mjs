import assert from 'node:assert/strict'
import { test } from 'node:test'
import { adoptFees } from '../src/storage/cases.ts'
import { blankClient, closeCase, feeTask, saveFee, settleFee, validCrm } from '../src/storage/crm.ts'
import { asksFeeOutcome, feeStatus, incomeSummary } from '../src/calculations/fees.ts'

const valid = () => true
const crmOf = (...clients) => ({ clients, meetings: [], tasks: [], proposals: [] })

test('a case keeps its fee, and closing asks whether it arrived', () => {
  const client = { ...blankClient('דנה', 1), stage: 'approval' }
  let crm = saveFee(crmOf(client), client.id, { kind: 'shared', partner: ' יוסי ', amount: '2000', status: 'expected', condition: '' }, '2026-12-01', 2)
  assert.deepEqual(crm.clients[0].fee, { kind: 'shared', partner: 'יוסי', amount: '2000', status: 'expected' })
  assert.ok(validCrm(crm, valid))
  assert.equal(asksFeeOutcome(crm.clients[0]), false)

  crm = closeCase(crm, client.id, '2026-12-05', 3)
  assert.equal(asksFeeOutcome(crm.clients[0]), true)
  assert.equal(feeStatus(crm.clients[0]), 'pending')

  crm = settleFee(crm, client.id, 'pending', '2026-12-05', 4)
  const task = crm.tasks.find(item => item.title === feeTask)
  assert.equal(task.due, '2026-12-19')
  assert.equal(asksFeeOutcome(crm.clients[0]), false)
  assert.ok(validCrm(crm, valid))

  crm = settleFee(crm, client.id, 'received', '2026-12-10', 5)
  assert.deepEqual(crm.clients[0].fee, { kind: 'shared', partner: 'יוסי', amount: '2000', status: 'received', settledAt: '2026-12-10', receivedAmount: '2000' })
  assert.equal(crm.tasks.find(item => item.title === feeTask).done, true)
  assert.equal(crm.clients[0].log[0].text, 'שכר הטרחה התקבל')
})

test('an own case drops the partner, and invalid fees are refused', () => {
  const client = blankClient('רון', 1)
  const crm = saveFee(crmOf(client), client.id, { kind: 'own', partner: 'יוסי', amount: '5000', status: 'expected' }, '2026-12-01', 2)
  assert.equal(crm.clients[0].fee.partner, undefined)
  assert.equal(validCrm(crmOf({ ...client, fee: { kind: 'own', status: 'maybe' } }), valid), false)
  assert.equal(validCrm(crmOf({ ...client, fee: { kind: 'own', status: 'expected', amount: '12a' } }), valid), false)
  assert.equal(validCrm(crmOf({ ...client, fee: { kind: 'own', status: 'expected', settledAt: '2026-01-01' } }), valid), false)
})

test('income totals split shared and own cases, by period', () => {
  const at = (stage, fee) => ({ stage, fee })
  const clients = [
    at('offers', { kind: 'own', amount: '5000', status: 'expected' }),
    at('closed', { kind: 'shared', amount: '2000', status: 'expected' }),
    at('closed', { kind: 'shared', amount: '1500', status: 'pending' }),
    at('closed', { kind: 'shared', amount: '2000', status: 'received', settledAt: '2026-12-02', receivedAmount: '1800' }),
    at('closed', { kind: 'own', amount: '6000', status: 'received', settledAt: '2026-03-02', receivedAmount: '6000' }),
    at('closed', { kind: 'own', amount: '3000', status: 'lost', settledAt: '2026-12-03' }),
    at('offers', undefined),
  ]
  const month = incomeSummary(clients, 'month', '2026-12-17')
  assert.deepEqual(month.expected, { count: 1, amount: 5000 })
  assert.deepEqual(month.pending, { count: 2, amount: 3500 })
  assert.deepEqual(month.received, { count: 1, amount: 1800 })
  assert.deepEqual(month.lost, { count: 1, amount: 3000 })
  assert.deepEqual(month.byKind.shared, { expected: 0, pending: 3500, received: 1800 })
  assert.deepEqual(incomeSummary(clients, 'year', '2026-12-17').received, { count: 2, amount: 7800 })
  assert.equal(incomeSummary(clients, 'all', '2027-01-01').received.count, 2)
  assert.equal(incomeSummary(clients, 'year', '2027-01-01').received.count, 0)
})

test('an older fee agreement becomes the payment condition', () => {
  const client = { ...blankClient('דנה', 1), handoff: { receivedStage: 'mix', context: '', feeAgreement: '20% משכר הטרחה' } }
  const empty = { ...blankClient('רון', 1), handoff: { receivedStage: 'mix', context: '', feeAgreement: '' } }
  const data = adoptFees({ version: 1, entries: [], ...crmOf(client, empty) })
  assert.deepEqual(data.clients[0].fee, { kind: 'shared', status: 'expected', condition: '20% משכר הטרחה' })
  assert.equal('feeAgreement' in data.clients[0].handoff, false)
  assert.equal(data.clients[1].fee, undefined)
  assert.equal('feeAgreement' in data.clients[1].handoff, false)
})
