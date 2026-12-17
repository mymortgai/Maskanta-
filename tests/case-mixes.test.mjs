import assert from 'node:assert/strict'
import { test } from 'node:test'
import { adoptCaseMixes } from '../src/storage/cases.ts'
import {
  blankClient, caseMixes, duplicateMix, removeMix, renameMix, requestedMix, saveCaseMix, selectMix, validCrm,
} from '../src/storage/crm.ts'

const track = { id: 1, type: 'fixed', allocation: 'amount', share: '900000', months: '360', rate: '4.5', useAnchor: false,
  anchor: '', margin: '0', reset: '60', repayment: 'annuity', grace: 'none', graceMonths: '0' }
const mix = { total: '900000', index: '0', tracks: [track], scenarios: false, changeMonth: '13', rateIncrease: '2',
  indexIncrease: '2', custom: false, customIndex: '0', customRate: '0' }
const validMix = value => typeof value === 'object' && Array.isArray(value.tracks)

test('a case keeps several mixes, and one is selected for submission', () => {
  const client = blankClient('דנה', 1)
  let crm = { clients: [client], meetings: [], tasks: [], proposals: [] }
  crm = saveCaseMix(crm, client.id, 'a', mix, undefined, 2)
  assert.equal(requestedMix(crm, client.id).id, 'a')
  assert.equal(crm.proposals[0].title, 'תמהיל 1')

  // A second mix keeps the first one selected, instead of leaving the case without a choice.
  crm = saveCaseMix(crm, client.id, 'b', mix, 'יציב', 3)
  assert.equal(requestedMix(crm, client.id).id, 'a')
  assert.ok(validCrm(crm, validMix))

  crm = selectMix(crm, client.id, 'b', 4)
  assert.equal(requestedMix(crm, client.id).id, 'b')
  assert.deepEqual(caseMixes(crm, client.id).map(item => Boolean(item.selected)), [false, true])
  assert.equal(crm.clients[0].log[0].text, 'נבחר להגשה: יציב')

  crm = duplicateMix(crm, client.id, 'b', 5)
  assert.equal(caseMixes(crm, client.id)[2].title, 'יציב (עותק)')
  crm = renameMix(crm, 'a', 'חסכוני')
  assert.equal(caseMixes(crm, client.id)[0].title, 'חסכוני')

  // Removing the selected mix leaves no choice while two remain.
  crm = removeMix(crm, client.id, 'b', 6)
  assert.equal(requestedMix(crm, client.id), undefined)
  assert.equal(validCrm({ ...crm, proposals: crm.proposals.map(item => ({ ...item, selected: true })) }, validMix), false)
})

test('mixes saved as calculations to a case move to the case mixes', () => {
  const client = blankClient('דנה', 1)
  const requested = { id: 'r', clientId: client.id, bank: '', status: 'received', notes: '', mix, updated: 1 }
  const entry = (id, title, clientId = client.id) => ({ id, title, updated: 2, clientId, data: { kind: 'mix', ...mix } })
  const data = { version: 1, clients: [client], proposals: [requested],
    entries: [entry('e2', 'שני'), entry('e1', 'ראשון'), entry('x', 'אחר', 'missing'), { id: 'c', title: 'חישוב', updated: 1, data: { kind: 'calculator', calculator: 'pti', input: {} } }] }
  const adopted = adoptCaseMixes(data)
  assert.deepEqual(adopted.entries.map(item => item.id), ['x', 'c'])
  assert.deepEqual(adopted.proposals.map(item => [item.id, item.title ?? '', Boolean(item.selected)]), [['r', '', true], ['e1', 'ראשון', false], ['e2', 'שני', false]])
  assert.equal('kind' in adopted.proposals[1].mix, false)
  assert.equal(adoptCaseMixes(adopted), adopted)
})
