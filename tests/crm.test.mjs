import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addDays, attention, blankClient, moveStage, pipeline, sortClients, stageTasks, taskGroup, taskStage, taskStatus, validCrm, withStatus, whatsappLink,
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

const mix = {
  total: '600000', index: '0', scenarios: false, changeMonth: '13', rateIncrease: '2', indexIncrease: '2',
  custom: false, customIndex: '0', customRate: '0',
  tracks: [{ id: 1, type: 'fixed', allocation: 'amount', share: '600000', months: '240', rate: '4.5', useAnchor: false,
    anchor: '', margin: '0', reset: '60', repayment: 'annuity', grace: 'none', graceMonths: '0' }],
}

test('submitting to banks copies the requested mix, opens follow-ups and moves the stage once', async () => {
  const { submitToBanks, receiveOffer, chooseOffer } = await import('../src/storage/crm.ts')
  const client = blankClient('נועה', now)
  const requested = { id: 'r', clientId: client.id, bank: '', status: 'received', notes: '', mix, updated: now }
  let crm = { clients: [client], meetings: [], tasks: [], proposals: [requested] }
  crm = submitToBanks(crm, client.id, ['בנק לאומי', 'מזרחי טפחות'], today, now)
  const offers = crm.proposals.filter(item => item.bank)
  assert.equal(offers.length, 2)
  assert.ok(offers.every(item => item.status === 'waiting' && item.mix.tracks[0].rate === '4.5' && item.mix !== mix))
  assert.equal(crm.clients[0].stage, 'submitted')
  assert.equal(crm.tasks.filter(task => task.title.startsWith('מעקב הצעה')).length, 2)
  assert.equal(submitToBanks(crm, client.id, ['בנק לאומי'], today, now), crm)

  const leumi = offers.find(item => item.bank === 'בנק לאומי')
  crm = receiveOffer(crm, leumi.id, '2026-12-20', today, now)
  assert.equal(crm.proposals.find(item => item.id === leumi.id).status, 'received')
  assert.ok(crm.tasks.find(task => task.title === 'מעקב הצעה · בנק לאומי').done)
  assert.equal(crm.tasks.find(task => task.title.startsWith('תוקף הצעת')).due, '2026-12-18')
  assert.equal(crm.clients[0].stage, 'offers')

  crm = chooseOffer(crm, leumi.id, today, now)
  assert.equal(crm.proposals.find(item => item.id === leumi.id).status, 'chosen')
  assert.equal(crm.clients[0].stage, 'negotiation')
  assert.deepEqual(readVault({ version: 1, entries: [], ...crm }).proposals, crm.proposals)
  assert.throws(() => readVault({ version: 1, entries: [], ...crm, proposals: [{ ...requested, status: 'maybe' }] }))
  assert.throws(() => readVault({ version: 1, entries: [], ...crm, proposals: [{ ...requested, mix: { ...mix, tracks: [] } }] }))
})

test('a stored mix summary matches its schedule and rejects incomplete mixes', async () => {
  const { summarizeMix } = await import('../src/calculations/mixInput.ts')
  const summary = summarizeMix(mix)
  assert.equal(summary.months, 240)
  assert.ok(Math.abs(summary.first - 3795.9) < 1)
  assert.ok(Math.abs(summary.total - summary.first * 240) < 1)
  assert.ok(summary.perShekel > 1.5 && summary.perShekel < 1.6)
  assert.equal(summarizeMix({ ...mix, tracks: [{ ...mix.tracks[0], rate: '' }] }), undefined)
  assert.equal(summarizeMix({ ...mix, total: '700000' }), undefined)
})

test('money fields group thousands while typing and keep two decimals', async () => {
  const { groupDigits } = await import('../src/calculations/display.ts')
  assert.equal(groupDigits('1200000'), '1,200,000')
  assert.equal(groupDigits('1,2000'), '12,000')
  assert.equal(groupDigits('0012'), '12')
  assert.equal(groupDigits('1234.567'), '1,234.56')
  assert.equal(groupDigits('.5'), '0.5')
  assert.equal(groupDigits('abc'), '')
})

test('a calculator opened from a case starts from its amounts and combined income', async () => {
  const { clientInput } = await import('../src/calculations/clientInput.ts')
  const client = { ...blankClient('אבי', now), price: '1500000', loan: '900000', borrowers: [
    { name: 'אבי', income: '12000', employment: 'salaried', commitments: '1000' },
    { name: 'רונית', income: '9000', employment: 'self-employed', commitments: '' },
  ] }
  assert.deepEqual(clientInput(client, ['price', 'recognized', 'loan', 'legal']),
    { price: '1,500,000', recognized: '1,500,000', loan: '900,000' })
  assert.deepEqual(clientInput(client, ['income', 'commitments', 'payment']), { income: '21,000', commitments: '1,000' })
  assert.deepEqual(clientInput(blankClient('ריק', now), ['principal', 'income']), {})
})

test('advisor settings are validated in the vault and drive banks, stage tasks and the backup reminder', async () => {
  const { bankList, stageTemplates, backupDue, backupAge, validWorkspace } = await import('../src/storage/workspace.ts')
  const workspace = {
    banks: ['בנק לאומי', 'בנק אחר'],
    stageTasks: { mix: [{ title: 'לשלוח תמהיל ללקוח', days: 1 }] },
    profile: { name: 'יועץ', phone: '050-0000000', email: 'a@b.co', logo: 'data:image/png;base64,iVBORw0KGgo=' },
    lastBackup: now - 3 * 864e5,
  }
  assert.ok(validWorkspace(workspace))
  assert.deepEqual(readVault({ version: 1, entries: [], workspace }).workspace, workspace)
  assert.throws(() => readVault({ version: 1, entries: [], workspace: { banks: ['א', 'א'] } }))
  assert.throws(() => readVault({ version: 1, entries: [], workspace: { stageTasks: { unknown: [] } } }))
  assert.throws(() => readVault({ version: 1, entries: [], workspace: { stageTasks: { mix: [{ title: 'x', days: 400 }] } } }))
  assert.throws(() => readVault({ version: 1, entries: [], workspace: { profile: { ...workspace.profile, logo: 'javascript:alert(1)' } } }))

  assert.deepEqual(bankList(workspace), workspace.banks)
  assert.equal(bankList({}).length, 5)
  const client = blankClient('שרה', now)
  const moved = moveStage({ clients: [client], meetings: [], tasks: [] }, client.id, 'mix', today, now, stageTemplates(workspace))
  assert.deepEqual(moved.tasks.map(task => [task.title, task.due]), [['לשלוח תמהיל ללקוח', '2026-12-05']])
  assert.equal(stageTemplates({}), stageTasks)

  assert.equal(backupAge(workspace, now), 3)
  assert.equal(backupDue(workspace, true, now), false)
  assert.equal(backupDue({ lastBackup: now - 8 * 864e5 }, true, now), true)
  assert.equal(backupDue({}, true, now), true)
  assert.equal(backupDue({}, false, now), false)
})

test('the client report lists the requested tracks and only offers that were received', async () => {
  const { caseReport } = await import('../src/calculations/report.ts')
  const { submitToBanks, receiveOffer, chooseOffer } = await import('../src/storage/crm.ts')
  const client = { ...blankClient('נועה', now), price: '1000000', loan: '600000' }
  const requested = { id: 'r', clientId: client.id, bank: '', status: 'received', notes: '', mix, updated: now }
  let crm = submitToBanks({ clients: [client], meetings: [], tasks: [], proposals: [requested] }, client.id, ['בנק לאומי', 'בנק ירושלים'], today, now)
  assert.equal(caseReport(client, crm).offers.length, 0)
  const leumi = crm.proposals.find(item => item.bank === 'בנק לאומי')
  crm = chooseOffer(receiveOffer(crm, leumi.id, '2026-12-20', today, now), leumi.id, today, now)
  const report = caseReport(client, crm)
  assert.equal(report.ltv, 60)
  assert.deepEqual(report.requested.tracks, [{ type: 'קל״צ · קבועה לא צמודה', amount: 600000, share: 100, rate: 4.5, months: 240, repayment: 'שפיצר' }])
  assert.deepEqual(report.offers.map(offer => [offer.bank, offer.chosen, offer.validUntil]), [['בנק לאומי', true, '2026-12-20']])
  assert.equal(caseReport({ ...client, id: 'other' }, crm).requested, undefined)
})

test('the report and financing calculator use the same deal values, including older cases', async () => {
  const { clientInput } = await import('../src/calculations/clientInput.ts')
  const { caseReport } = await import('../src/calculations/report.ts')
  const { forms, validate } = await import('../src/calculations/forms/index.ts')
  const client = { ...blankClient('נועה', now), price: '2000000', loan: '1500000' }
  const crm = { clients: [client], meetings: [], tasks: [], proposals: [] }
  for (const [recognizedValue, expected] of [[undefined, '75.00'], ['1900000', '78.95'], ['2100000', '75.00']]) {
    const deal = { ...client, recognizedValue }
    const form = forms.financing
    const { values, errors } = validate(form, clientInput(deal, form.fields.map(field => field.key)))
    assert.deepEqual(errors, {})
    const report = caseReport(deal, crm)
    assert.equal(report.ltv.toFixed(2), expected)
    assert.equal(report.ltv, form.calculate(values).results[0].value)
  }
  assert.equal(caseReport({ ...client, price: '' }, crm).ltv, undefined)
})

test('a task exports a local calendar reminder with a stable separate UID', async () => {
  const { taskIcs } = await import('../src/storage/ics.ts')
  const task = { id: 'abc', title: 'לבדוק הצעה, לעדכן\rלקוח', due: '2026-12-04' }
  const file = taskIcs(task, new Date('2026-12-04T08:00:00Z'))
  assert.match(file, /UID:task-abc@mashkanta-pro\r\n/)
  assert.match(file, /DTSTART:20261204T090000\r\nDTEND:20261204T091500\r\n/)
  assert.match(file, /TRIGGER:PT0M\r\n/)
  assert.ok(file.includes('SUMMARY:לבדוק הצעה\\, לעדכן\\nלקוח'))
})

test('a meeting exports as a calendar event at its local time, escaped and folded', async () => {
  const { meetingIcs, monthGrid } = await import('../src/storage/ics.ts')
  const meeting = { id: 'm1', date: '2026-12-31', time: '23:30', minutes: 60, location: 'רחוב הרצל 1, תל אביב', notes: 'להביא תלושים;\nולבדוק' }
  const ics = meetingIcs(meeting, 'פגישה בבנק · משפחת כהן', new Date('2026-12-04T08:00:00Z'))
  assert.match(ics, /DTSTART:20261231T233000\r\n/)
  assert.match(ics, /DTEND:20270101T003000\r\n/)
  assert.match(ics, /DTSTAMP:20261204T080000Z/)
  assert.match(ics, /LOCATION:רחוב הרצל 1\\, תל אביב/)
  assert.ok(ics.replace(/\r\n /g, '').includes('DESCRIPTION:להביא תלושים\\;\\nולבדוק\r\n'))
  assert.ok(ics.split('\r\n').every(line => new TextEncoder().encode(line).length <= 75))
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'))

  const december = monthGrid('2026-12')
  assert.equal(december.length % 7, 0)
  assert.equal(december[0], '2026-11-29')
  assert.ok(december.includes('2026-12-01') && december.includes('2026-12-31'))
  assert.equal(monthGrid('2026-02').length, 28)
  assert.equal(monthGrid('2026-08').length, 42)
})

test('the document checklist follows the borrowers and is stored as checkmarks only', async () => {
  const { documentChecklist } = await import('../src/storage/crm.ts')
  const client = { ...blankClient('דוד', now), borrowers: [
    { name: 'דוד', income: '15000', employment: 'salaried', commitments: '1200' },
    { name: 'מיכל', income: '9000', employment: 'self', commitments: '' },
  ] }
  const titles = documentChecklist(client).map(item => item.title)
  assert.ok(titles.includes('3 תלושי שכר אחרונים') && titles.includes('שומות מס לשנתיים האחרונות') && titles.includes('דוח יתרות הלוואות קיימות'))
  assert.ok(!documentChecklist(blankClient('א', now)).some(item => item.title.includes('שומות')))
  const documents = documentChecklist(client).map((item, index) => index ? item : { ...item, received: true, at: now })
  const vault = { version: 1, entries: [], clients: [{ ...client, documents }] }
  assert.deepEqual(readVault(vault).clients[0].documents, documents)
  assert.throws(() => readVault({ ...vault, clients: [{ ...client, documents: [{ id: 'd', title: 'x', received: 'yes' }] }] }))
  assert.throws(() => readVault({ ...vault, clients: [{ ...client, documents: [{ id: 'd', title: ' ', received: true }] }] }))
})

test('tasks carry a stage and a three-way status', () => {
  const client = blankClient('כהן', now)
  const crm = moveStage({ clients: [client], meetings: [], tasks: [], proposals: [] }, client.id, 'approval', today, now)
  assert.ok(crm.tasks.every(task => task.stage === 'approval'))
  assert.equal(validCrm(crm), true)
  const task = crm.tasks[0]
  assert.equal(taskStatus(task), 'open')
  const working = withStatus(task, 'progress')
  assert.equal(taskStatus(working), 'progress')
  assert.equal(working.done, false)
  assert.equal(validCrm({ ...crm, tasks: [working] }), true)
  const done = withStatus(working, 'done')
  assert.equal(taskStatus(done), 'done')
  assert.equal('progress' in done, false)
  assert.equal(validCrm({ ...crm, tasks: [{ ...task, stage: 'nope' }] }), false)
  // Older tasks without a stage are matched by title.
  const old = { id: 'a', title: stageTasks.approval[0].title, done: false, created: now }
  assert.equal(taskStage(old), 'approval')
  assert.equal(taskStage({ ...old, title: 'מעקב הצעה · לאומי' }), 'submitted')
  assert.equal(taskStage({ ...old, title: 'להתקשר' }), undefined)
})

test('document review follows the most recent closure and needs an attached PDF', async () => {
  const { documentsDueForReview } = await import('../src/storage/workspace.ts')
  const client = blankClient('לקוח לדוגמה', now)
  client.documents = [{ id: 'doc', title: 'תלוש', received: true, file: { id: '0123456789abcdef', name: 'document.pdf', size: 20, added: now } }]
  const crm = { clients: [client], meetings: [], tasks: [], proposals: [] }
  const closed = moveStage(crm, client.id, 'closed', today, now)
  const days = { documentReviewDays: 30 }
  const later = now + 30 * 864e5
  assert.equal(documentsDueForReview(closed.clients[0], undefined, later), false)
  assert.equal(documentsDueForReview(closed.clients[0], days, later - 1), false)
  assert.equal(documentsDueForReview({ ...closed.clients[0], updated: later }, days, later), true)
  assert.equal(documentsDueForReview({ ...closed.clients[0], closedAt: undefined, updated: later }, days, later), true)
  assert.equal(documentsDueForReview({ ...closed.clients[0], documents: [] }, days, later), false)
  const reopened = moveStage(closed, client.id, 'approval', today, later)
  assert.equal(documentsDueForReview(reopened.clients[0], days, later), false)
  const reclosed = moveStage(reopened, client.id, 'closed', today, later)
  assert.equal(documentsDueForReview(reclosed.clients[0], days, later), false)
})

test('application summary counts the selected payslip average once and keeps missing totals blank', async () => {
  const { applicationSummary, clientInput } = await import('../src/calculations/clientInput.ts')
  const client = {
    ...blankClient('תיק בדיקה', now), price: '2200000', recognizedValue: '2000000', loan: '1500000',
    borrowers: [
      { name: 'לווה א׳', employment: 'salaried', income: '10000', commitments: '500',
        payslips: ['12000', '13000', '14000'], usePayslipAverage: true, additionalIncome: [{ source: 'שכירות', amount: '1000' }] },
      { name: 'לווה ב׳', employment: 'salaried', income: '8000', commitments: '0' },
    ],
  }
  assert.deepEqual(applicationSummary(client), { income: 22000, commitments: 500, available: 21500, financingRatio: 75 })
  assert.deepEqual(clientInput(client, ['income', 'commitments']), { income: '22,000', commitments: '500' })
  client.borrowers[0].payslips[0] = ''
  assert.equal(applicationSummary(client).income, undefined)
  assert.equal(applicationSummary(client).available, undefined)
})
