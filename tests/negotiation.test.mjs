import assert from 'node:assert/strict'
import { test } from 'node:test'
import { negotiationPoints, offerColumns, offerSavings } from '../src/calculations/offerComparison.ts'
import { blankClient, chooseOffer, finishNegotiation, validCrm, withOfferEvent } from '../src/storage/crm.ts'

const track = (type, share, rate) => ({
  id: 1, type, allocation: 'amount', share, months: '360', rate, useAnchor: false, anchor: '', margin: '0', reset: '60',
  repayment: 'annuity', grace: 'none', graceMonths: '0',
})
const mix = tracks => ({ total: '900000', index: '0', tracks, scenarios: false, changeMonth: '13', rateIncrease: '2', indexIncrease: '2',
  custom: false, customIndex: '0', customRate: '0' })
const proposal = (id, bank, tracks, more = {}) => ({ id, clientId: 'c', bank, status: 'received', notes: '', updated: 1, mix: mix(tracks), ...more })

const a = proposal('a', 'בנק א', [track('prime', '450000', '4.5'), track('fixed', '450000', '4.8')], { costs: { opening: '3000' } })
const b = proposal('b', 'בנק ב', [track('prime', '450000', '4.3'), track('fixed', '450000', '5.1')], { costs: { opening: '1500' } })

test('negotiation points name what another bank offers for less', () => {
  const columns = offerColumns(undefined, [a, b])
  const forA = negotiationPoints(columns, 'a')
  assert.ok(forA.includes('פריים: 4.50% לעומת 4.30% בבנק ב'))
  assert.ok(forA.includes('עמלת פתיחת תיק: 3,000 ₪ לעומת 1,500 ₪ בבנק ב'))
  assert.ok(negotiationPoints(columns, 'b').some(point => point.startsWith('קל״צ')))
  assert.deepEqual(negotiationPoints(offerColumns(undefined, [a]), 'a'), [])
})

test('savings compare the chosen offer with its first version and the costliest offer', () => {
  const chosen = { ...b, status: 'chosen' }
  const columns = offerColumns(undefined, [a, chosen])
  const total = columns[1].summary.total
  const savings = offerSavings(columns, [{ at: 1, kind: 'update', text: 'ההצעה הראשונה', total: Math.round(total) + 20000 }])
  assert.equal(savings.bank, 'בנק ב')
  assert.ok(Math.abs(savings.fromFirst - 20000) < 1)
  assert.equal(offerSavings(offerColumns(undefined, [a, b])), undefined)
})

test('choosing keeps the reason and finishing declines waiting offers and moves to approval', () => {
  const client = { ...blankClient('דנה'), id: 'c', stage: 'offers' }
  let crm = { clients: [client], meetings: [], proposals: [a, b, proposal('w', 'בנק ג', [], { status: 'waiting', mix: undefined })],
    tasks: [{ id: 't1', clientId: 'c', title: 'מעקב הצעה · בנק ג', done: false, created: 1 }] }
  crm = chooseOffer(crm, 'b', '2026-12-17', 2, 'עלות כוללת נמוכה')
  assert.equal(crm.proposals.find(item => item.id === 'b').reason, 'עלות כוללת נמוכה')
  assert.equal(crm.clients[0].stage, 'negotiation')
  crm = chooseOffer(crm, 'a', '2026-12-17', 3)
  assert.equal(crm.proposals.find(item => item.id === 'b').reason, undefined)
  crm = finishNegotiation(crm, 'c', '2026-12-17', 4)
  assert.equal(crm.proposals.find(item => item.id === 'w').status, 'declined')
  assert.equal(crm.proposals.find(item => item.id === 'b').status, 'received')
  assert.equal(crm.tasks.find(item => item.id === 't1').done, true)
  assert.equal(crm.clients[0].stage, 'approval')
})

test('offer history, contact and reason are checked when stored', () => {
  const crm = proposals => ({ clients: [], meetings: [], tasks: [], proposals })
  const valid = () => true
  const withCall = withOfferEvent(a, { at: 5, kind: 'call', text: 'ביקשתי הורדה' })
  assert.equal(validCrm(crm([{ ...withCall, contact: { name: 'רון', phone: '03-0000000' }, reason: 'זול' }]), valid), true)
  assert.equal(validCrm(crm([{ ...a, history: [{ at: 5, kind: 'other', text: '' }] }]), valid), false)
  assert.equal(validCrm(crm([{ ...a, history: [{ at: 5, kind: 'update', text: '', total: -1 }] }]), valid), false)
  assert.equal(validCrm(crm([{ ...a, reason: 'x'.repeat(301) }]), valid), false)
  let many = a
  for (let index = 0; index < 70; index++) many = withOfferEvent(many, { at: index + 1, kind: 'call', text: String(index) })
  assert.equal(many.history.length, 60)
})
