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
