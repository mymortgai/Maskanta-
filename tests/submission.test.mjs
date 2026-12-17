import assert from 'node:assert/strict'
import { test } from 'node:test'
import { submissionReadiness } from '../src/calculations/submissionReadiness.ts'
import { blankClient, validCrm } from '../src/storage/crm.ts'

const today = '2026-12-17'
function ready() {
  const client = blankClient('אורי')
  client.price = '2000000'
  client.application = { submission: {
    block: '6543', parcel: '120', subParcel: '4', rooms: '4.5', area: '110', purchaseType: 'second-hand', contractDate: '2026-12-01',
    payments: [{ date: '2026-12-01', amount: '200000' }, { date: '2027-03-01', amount: '1000000' }, { date: '2027-01-15', amount: '800000' }],
    lawyer: { name: 'עו״ד כהן', phone: '050-0000000' }, homeBank: 'בנק לאומי', targetBanks: ['בנק לאומי', 'מזרחי טפחות'],
  } }
  client.documents = [{ id: 'a', title: 'ת״ז', received: true }, { id: 'b', title: 'תלושים', received: false }]
  return client
}

test('readiness lists what the banks still need', () => {
  const result = submissionReadiness(ready(), true, today)
  assert.equal(result.scheduled, 2000000)
  assert.equal(result.scheduleMismatch, false)
  assert.equal(result.nextPayment, '2027-01-15')
  assert.deepEqual(result.missing, ['מסמכים (1 מתוך 2 התקבלו)'])
  const empty = submissionReadiness(blankClient('חדש'), false, today)
  assert.deepEqual(empty.missing, ['תמהיל מבוקש', 'גוש וחלקה', 'סוג הרכישה', 'תאריך חתימת החוזה', 'לוח תשלומים למוכר', 'עורך דין', 'בנקים להגשה'])
})

test('a payment schedule that does not add up to the price is flagged', () => {
  const client = ready()
  client.application.submission.payments.pop()
  assert.equal(submissionReadiness(client, true, today).scheduleMismatch, true)
})

test('stored submission details are checked', () => {
  const crm = client => ({ clients: [client], meetings: [], tasks: [], proposals: [] })
  const good = ready()
  assert.equal(validCrm(crm(good)), true)
  for (const broken of [{ rooms: '4.3' }, { area: '12345' }, { purchaseType: 'gift' }, { block: 'abc' },
    { payments: [{ amount: '1.5' }] }, { targetBanks: ['בנק לאומי', 'בנק לאומי'] }, { lawyer: { name: 'x' } }]) {
    assert.equal(validCrm(crm({ ...good, application: { submission: { ...good.application.submission, ...broken } } })), false)
  }
})
