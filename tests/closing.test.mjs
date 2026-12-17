import assert from 'node:assert/strict'
import { test } from 'node:test'
import { approvalCheck } from '../src/calculations/closing.ts'
import { approvalReminder, blankClient, saveApproval, validCrm } from '../src/storage/crm.ts'

const client = () => ({ ...blankClient('דנה'), id: 'c', loan: '900000', stage: 'approval' })

test('an approval matching the chosen offer and in force raises nothing', () => {
  const check = approvalCheck(client(), { date: '2026-12-10', validUntil: '2027-03-10', amount: '900000' }, 900000, '2026-12-17')
  assert.deepEqual(check.warnings, [])
  assert.deepEqual(check.missing, [])
  assert.equal(check.daysLeft, 83)
})

test('a different amount, a changed mix and a near expiry are flagged', () => {
  const check = approvalCheck(client(), { validUntil: '2026-12-27', amount: '850000', changed: true, changes: 'פריים עד שליש' }, 900000, '2026-12-17')
  assert.equal(check.warnings.length, 3)
  assert.match(check.warnings[0], /850,000 ₪ שונה מסכום ההצעה שנבחרה 900,000 ₪/)
  assert.match(check.warnings[1], /פריים עד שליש/)
  assert.match(check.warnings[2], /נותרו 10 ימים/)
  assert.deepEqual(check.missing, ['תאריך האישור'])
  assert.match(approvalCheck(client(), { validUntil: '2026-12-01' }, undefined, '2026-12-17').warnings[0], /פג/)
  assert.deepEqual(approvalCheck(client(), undefined, undefined, '2026-12-17').missing, ['אישור עקרוני'])
})

test('saving an approval keeps one reminder a week before it expires', () => {
  let crm = { clients: [client()], meetings: [], proposals: [], tasks: [] }
  crm = saveApproval(crm, 'c', { bank: 'בנק לאומי', validUntil: '2027-03-10', amount: '900000', changed: false, changes: '' }, '2026-12-17', 1)
  assert.deepEqual(crm.clients[0].closing.approval, { bank: 'בנק לאומי', validUntil: '2027-03-10', amount: '900000' })
  assert.equal(crm.tasks[0].title, approvalReminder)
  assert.equal(crm.tasks[0].due, '2027-03-03')
  crm = saveApproval(crm, 'c', { validUntil: '2026-12-20' }, '2026-12-17', 2)
  assert.equal(crm.tasks.filter(task => task.title === approvalReminder).length, 1)
  assert.equal(crm.tasks[0].due, '2026-12-17')
  assert.equal(validCrm(crm), true)
  const bad = { ...crm, clients: [{ ...crm.clients[0], closing: { approval: { amount: '-5' } } }] }
  assert.equal(validCrm(bad), false)
})

import { appraisalCheck } from '../src/calculations/closing.ts'
import { saveAppraisal } from '../src/storage/crm.ts'

const limits = { sole: 75, replacement: 70, investment: 50, pti: 50, months: 360, source: 'test', date: '2026-06-30' }
const dealClient = () => ({ ...client(), price: '1400000', loan: '1000000', application: { propertyType: 'sole', propertyLocation: 'חיפה' } })

test('a low appraisal lowers the maximum loan and is flagged', () => {
  const low = { ...dealClient(), closing: { approval: { amount: '1000000' } } }
  const check = appraisalCheck(low, { name: 'רון', date: '2027-01-05', time: '10:00', value: '1300000' }, limits, '2026-12-17')
  assert.equal(check.maxLoan, 975000)
  assert.ok(check.ltv > 75)
  assert.equal(check.warnings.length, 3)
  assert.match(check.warnings[0], /נמוך ממחיר הרכישה ב־100,000 ₪/)
  assert.deepEqual(check.missing, [])
  assert.deepEqual(appraisalCheck(dealClient(), { value: '1500000' }, limits, '2026-12-17').warnings, [])
})

test('saving an appraisal books the visit, sets the value and closes the stage task', () => {
  let crm = { clients: [dealClient()], meetings: [], proposals: [],
    tasks: [{ id: 't', clientId: 'c', title: 'לתאם שמאות', done: false, created: 1 }] }
  crm = saveAppraisal(crm, 'c', { name: 'רון', phone: '050-1', date: '2027-01-05', time: '10:00', fee: '', value: undefined }, 1)
  assert.equal(crm.meetings.length, 1)
  assert.deepEqual([crm.meetings[0].type, crm.meetings[0].location, crm.meetings[0].notes], ['appraisal', 'חיפה', 'שמאי: רון · 050-1'])
  assert.equal(crm.tasks[0].done, true)
  const meetingId = crm.clients[0].closing.appraisal.meetingId
  crm = saveAppraisal(crm, 'c', { ...crm.clients[0].closing.appraisal, time: '11:30', value: '1450000' }, 2)
  assert.equal(crm.meetings.length, 1)
  assert.equal(crm.meetings[0].id, meetingId)
  assert.equal(crm.meetings[0].time, '11:30')
  assert.equal(crm.clients[0].recognizedValue, '1450000')
  assert.equal(validCrm(crm), true)
  crm = saveAppraisal(crm, 'c', { name: 'רון', value: '1450000' }, 3)
  assert.equal(crm.meetings.length, 0)
  assert.equal(crm.clients[0].closing.appraisal.meetingId, undefined)
})

import { insuranceCheck } from '../src/calculations/closing.ts'
import { insuranceTask, saveInsurance } from '../src/storage/crm.ts'

test('insurance lists what is missing and compares premiums with the bank quote', () => {
  const check = insuranceCheck({ life: { company: 'הראל', premium: '180', pledged: true }, property: { premium: '60' } }, '200')
  assert.equal(check.monthly, 240)
  assert.match(check.warnings[0], /240 ₪ לחודש\) גבוהות מהביטוח שהבנק הציע \(200 ₪/)
  assert.deepEqual(check.missing, ['חברת ביטוח המבנה', 'שעבוד ביטוח המבנה'])
  assert.deepEqual(insuranceCheck({ life: { company: 'הראל', pledged: true }, property: { viaBank: true } }, undefined).missing, [])
  assert.equal(insuranceCheck(undefined, undefined).missing.length, 4)
})

test('pledging both policies closes the insurance task; a bank policy drops its own pledge fields', () => {
  let crm = { clients: [client()], meetings: [], proposals: [], tasks: [{ id: 't', clientId: 'c', title: insuranceTask, done: false, created: 1 }] }
  crm = saveInsurance(crm, 'c', { life: { company: 'הראל', pledged: false, pledgeDate: '2026-12-01' }, property: {} }, 1)
  assert.deepEqual(crm.clients[0].closing.insurance, { life: { company: 'הראל' }, property: undefined })
  assert.equal(crm.tasks[0].done, false)
  crm = saveInsurance(crm, 'c', { life: { company: 'הראל', pledged: true }, property: { viaBank: true, company: 'x', pledged: true } }, 2)
  assert.deepEqual(crm.clients[0].closing.insurance.property, { viaBank: true })
  assert.equal(crm.tasks[0].done, true)
  assert.equal(validCrm(JSON.parse(JSON.stringify(crm))), true)
})

import { addClosingDocuments, closingDocumentTitles } from '../src/storage/crm.ts'
import { submissionReadiness } from '../src/calculations/submissionReadiness.ts'

test('closing documents follow the deal and insurance and are added once', () => {
  const base = client()
  assert.ok(!closingDocumentTitles(base).includes('מכתב החרגה וערבות חוק מכר'))
  const contractor = { ...base, application: { submission: { purchaseType: 'contractor' } }, closing: { insurance: { property: { viaBank: true } } } }
  const titles = closingDocumentTitles(contractor)
  assert.ok(titles.includes('מכתב החרגה וערבות חוק מכר'))
  assert.ok(!titles.includes('אישור שעבוד ביטוח מבנה'))
  const once = addClosingDocuments(base, 1)
  assert.equal(once.documents.length, closingDocumentTitles(base).length)
  assert.ok(once.documents.every(item => item.stage === 'closing' && !item.received))
  assert.equal(addClosingDocuments(once, 2).documents.length, once.documents.length)
  assert.equal(validCrm({ clients: [once], meetings: [], proposals: [], tasks: [] }), true)
  assert.equal(submissionReadiness(once, false, '2026-12-17').documents.total, 0)
})

import { saveSigning, signingChecklist, signingMessage, signingTask } from '../src/storage/crm.ts'

test('signing books the calendar, trims the checklist and writes the client message', () => {
  let crm = { clients: [{ ...client(), phone: '050-0000000' }], meetings: [], proposals: [],
    tasks: [{ id: 't', clientId: 'c', title: signingTask, done: false, created: 1 }] }
  crm = saveSigning(crm, 'c', { date: '2027-02-01', time: '09:30', place: ' בנק לאומי, סניף חיפה ', bring: ['ת״ז', ' ', 'חוזה'] }, 1)
  const signing = crm.clients[0].closing.signing
  assert.deepEqual(signing.bring, ['ת״ז', 'חוזה'])
  assert.equal(signing.place, 'בנק לאומי, סניף חיפה')
  assert.deepEqual([crm.meetings[0].type, crm.meetings[0].location, crm.meetings[0].minutes], ['signing', 'בנק לאומי, סניף חיפה', 90])
  assert.equal(crm.tasks[0].done, true)
  crm = saveSigning(crm, 'c', { ...signing, time: '11:00' }, 2)
  assert.equal(crm.meetings.length, 1)
  assert.equal(crm.meetings[0].time, '11:00')
  assert.equal(validCrm(crm), true)
  const message = signingMessage(crm.clients[0], crm.clients[0].closing.signing, 'בנק לאומי')
  assert.match(message, /^שלום דנה,\nהחתימות על המשכנתא בבנק לאומי נקבעו ל.*בשעה 11:00\./)
  assert.match(message, /יש להביא:\n• ת״ז\n• חוזה/)
  crm = saveSigning(crm, 'c', { place: 'x' }, 3)
  assert.equal(crm.meetings.length, 0)
  assert.ok(!signingChecklist({ ...client(), closing: { insurance: { property: { viaBank: true } } } }).includes('אישור שעבוד ביטוח מבנה'))
})

import { payoutCheck } from '../src/calculations/closing.ts'
import { payoutFromSchedule, savePayout, trancheTask } from '../src/storage/crm.ts'

test('the loan covers the last seller payments', () => {
  const payments = [{ date: '2027-03-01', amount: '500000' }, { date: '2027-01-01', amount: '400000' }, { date: '2027-06-01', amount: '500000' }]
  assert.deepEqual(payoutFromSchedule(payments, 900000), [{ date: '2027-03-01', amount: '400000' }, { date: '2027-06-01', amount: '500000' }])
  assert.deepEqual(payoutFromSchedule(payments, 2000000).map(item => item.amount), ['400000', '500000', '500000'])
})

test('tranches keep one reminder each until paid, and are checked against the loan', () => {
  let crm = { clients: [{ ...client(), closing: { signing: { date: '2027-02-01' } } }], meetings: [], proposals: [], tasks: [] }
  crm = savePayout(crm, 'c', [{ date: '2027-01-20', amount: '400000' }, { date: '2027-06-01', amount: '400000' }, { amount: '', date: undefined }], '2026-12-17', 1)
  assert.equal(crm.clients[0].closing.payout.length, 2)
  assert.deepEqual(crm.tasks.map(task => [task.title, task.due]), [[`${trancheTask} 1 · 400,000 ₪`, '2027-01-18'], [`${trancheTask} 2 · 400,000 ₪`, '2027-05-30']])
  const check = payoutCheck(crm.clients[0], crm.clients[0].closing.payout)
  assert.match(check.warnings[0], /800,000 ₪ נמוך מסכום ההלוואה 900,000 ₪/)
  assert.match(check.warnings[1], /לפני מועד החתימות/)
  crm = savePayout(crm, 'c', [{ date: '2027-02-05', amount: '900000', done: true }], '2026-12-17', 2)
  assert.equal(crm.tasks.length, 0)
  assert.equal(crm.clients[0].log[0].text, 'ההלוואה הועברה במלואה')
  assert.deepEqual(payoutCheck(crm.clients[0], crm.clients[0].closing.payout).warnings, [])
  assert.equal(validCrm(crm), true)
})

import { closingReadiness } from '../src/calculations/closing.ts'
import { closeCase } from '../src/storage/crm.ts'

test('closing readiness lists each part of final approval', () => {
  const empty = closingReadiness(dealClient(), undefined, undefined, limits, '2026-12-17')
  assert.deepEqual(empty.map(item => item.done), [false, false, false, false, false, false])
  assert.equal(empty[3].detail, 'טרם נפתחה רשימה')
  const ready = { ...dealClient(),
    documents: [{ id: 'd', title: 'x', received: true, stage: 'closing' }],
    closing: {
      approval: { date: '2026-12-01', validUntil: '2027-03-01', amount: '1000000' },
      appraisal: { value: '1400000' },
      insurance: { life: { company: 'הראל', pledged: true }, property: { viaBank: true } },
      signing: { date: '2026-12-15' },
      payout: [{ date: '2026-12-16', amount: '1000000', done: true }],
    } }
  assert.ok(closingReadiness(ready, 1000000, undefined, limits, '2026-12-17').every(item => item.done))
  const future = { ...ready, closing: { ...ready.closing, signing: { date: '2027-01-10' } } }
  assert.equal(closingReadiness(future, 1000000, undefined, limits, '2026-12-17')[4].detail, 'נקבעו ל־10.01.2027')
})

test('closing the case closes the final-approval tasks', () => {
  let crm = { clients: [dealClient()], meetings: [], proposals: [],
    tasks: [{ id: 'a', clientId: 'c', title: 'x', done: false, created: 1, stage: 'approval' }, { id: 'b', clientId: 'c', title: 'y', done: false, created: 1 }] }
  crm = closeCase(crm, 'c', '2026-12-17', 5)
  assert.equal(crm.clients[0].stage, 'closed')
  assert.equal(crm.clients[0].closedAt, 5)
  assert.deepEqual(crm.tasks.map(task => task.done), [true, false])
})
