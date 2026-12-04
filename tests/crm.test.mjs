import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addDays, attention, blankClient, moveStage, pipeline, sortClients, stageTasks, taskGroup, validCrm, whatsappLink,
} from '../src/storage/crm.ts'
import { readVault } from '../src/storage/cases.ts'

const today = '2026-12-04'
const now = Date.parse('2026-12-04T10:00:00')

test('task groups follow the due date relative to today', () => {
  assert.equal(taskGroup({}, today), 'none')
  assert.equal(taskGroup({ due: '2026-12-03' }, today), 'overdue')
  assert.equal(taskGroup({ due: today }, today), 'today')
  assert.equal(taskGroup({ due: '2026-12-11' }, today), 'week')
  assert.equal(taskGroup({ due: '2026-12-12' }, today), 'later')
  assert.equal(addDays('2026-12-30', 3), '2027-01-02')
})

test('moving a stage logs it once and opens that stage’s tasks', () => {
  const client = blankClient('דנה', now)
  const crm = { clients: [client], meetings: [], tasks: [] }
  const moved = moveStage(crm, client.id, 'approval', today, now)
  assert.equal(moved.clients[0].stage, 'approval')
  assert.match(moved.clients[0].log[0].text, /אישור סופי/)
  assert.equal(moved.tasks.length, stageTasks.approval.length)
  assert.ok(moved.tasks.every(task => task.clientId === client.id && !task.done && task.due > today))
  assert.equal(moveStage(moved, client.id, 'approval', today, now), moved)
  assert.ok(validCrm(moved))
})

test('attention flags overdue work, missing next steps and stale cases, never closed ones', () => {
  const client = { ...blankClient('יוסי', now), nextStep: 'לשלוח מסמכים', nextDate: '2026-12-10' }
  assert.equal(attention(client, [], today, now), undefined)
  assert.equal(attention({ ...client, nextStep: '' }, [], today, now), 'אין צעד הבא')
  assert.equal(attention({ ...client, nextDate: '2026-12-01' }, [], today, now), 'הצעד הבא עבר')
  const late = { id: 't', clientId: client.id, title: 'x', due: '2026-12-01', done: false, created: now }
  assert.equal(attention(client, [late], today, now), 'משימה באיחור')
  assert.equal(attention(client, [{ ...late, done: true }], today, now), undefined)
  assert.match(attention({ ...client, updated: now - 20 * 864e5 }, [], today, now), /ללא עדכון/)
  assert.equal(attention({ ...client, stage: 'closed', nextStep: '' }, [], today, now), undefined)
})

test('pipeline counts open stages and sorting puts cases needing attention first', () => {
  const calm = { ...blankClient('א', now), nextStep: 'שיחה', stage: 'mix' }
  const urgent = { ...blankClient('ב', now), stage: 'mix' }
  const closed = { ...blankClient('ג', now), stage: 'closed' }
  assert.deepEqual(pipeline([calm, urgent, closed]).find(item => item.stage === 'mix'), { stage: 'mix', count: 2 })
  assert.ok(!pipeline([closed]).some(item => item.stage === 'closed'))
  assert.deepEqual(sortClients([closed, calm, urgent], [], today, now).map(item => item.name), ['ב', 'א', 'ג'])
})

test('WhatsApp links use the international Israeli prefix', () => {
  assert.equal(whatsappLink('050-123-4567'), 'https://wa.me/972501234567')
  assert.equal(whatsappLink('+972 50 123 4567'), 'https://wa.me/972501234567')
  assert.equal(whatsappLink('123'), undefined)
})

test('the vault accepts client data and rejects malformed or unknown values', () => {
  const client = blankClient('רות', now)
  const meeting = { id: 'm', clientId: client.id, type: 'bank', date: today, time: '09:30', minutes: 60, location: '', notes: '' }
  const task = { id: 't', clientId: client.id, title: 'מעקב', due: today, done: false, created: now }
  const vault = { version: 1, entries: [], clients: [client], meetings: [meeting], tasks: [task] }
  assert.deepEqual(readVault(vault), vault)
  assert.deepEqual(readVault({ version: 1, entries: [] }), { version: 1, entries: [] })
  assert.throws(() => readVault({ ...vault, clients: [{ ...client, stage: 'unknown' }] }))
  assert.throws(() => readVault({ ...vault, clients: [{ ...client, borrowers: [] }] }))
  assert.throws(() => readVault({ ...vault, clients: [{ ...client, borrowers: Array(5).fill(client.borrowers[0]) }] }))
  assert.throws(() => readVault({ ...vault, clients: [{ ...client, borrowers: [{ ...client.borrowers[0], employment: 'toString' }] }] }))
  assert.throws(() => readVault({ ...vault, meetings: [{ ...meeting, time: '25:00' }] }))
  assert.throws(() => readVault({ ...vault, meetings: [{ ...meeting, type: 'constructor' }] }))
  assert.throws(() => readVault({ ...vault, tasks: [task, task] }))
  assert.throws(() => readVault({ ...vault, tasks: [{ ...task, due: '2026-02-30' }] }))
})
