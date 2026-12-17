import assert from 'node:assert/strict'
import { test } from 'node:test'
import { feasibility, guarantorSupport } from '../src/calculations/clientInput.ts'
import { sectionStates } from '../src/calculations/caseSections.ts'
import { addGuarantorDocuments, blankClient, guarantorDocumentTitles, signingChecklist, validCrm } from '../src/storage/crm.ts'

const limits = { sole: 75, replacement: 70, investment: 50, pti: 50, months: 360, source: 'test', date: '2026-06-30' }
const crmWith = client => ({ clients: [client], meetings: [], tasks: [], proposals: [] })

function readyClient() {
  const client = blankClient('דנה')
  client.price = '1400000'
  client.loan = '750000'
  client.application = { propertyType: 'sole', equity: '650000', creditHistory: 'clean' }
  client.borrowers[0] = { ...client.borrowers[0], income: '10000', commitments: '2000', birthDate: '1990-05-01' }
  return client
}
const guarantor = change => ({ name: 'משה', income: '12000', employment: 'salaried', commitments: '3000', kind: 'regular', ...change })

test('a regular guarantor does not change the repayment ratio', () => {
  const client = { ...readyClient(), guarantors: [guarantor()] }
  const result = feasibility(client, limits, undefined, '2026-12-17')
  assert.equal(result.disposable, 8000)
  assert.equal(result.maxPayment, 4000)
  assert.equal(result.support, undefined)
})

test('a supporting guarantor adds income less their own commitments', () => {
  const client = { ...readyClient(), guarantors: [guarantor({ kind: 'supporting' })] }
  const result = feasibility(client, limits, 40, '2026-12-17')
  assert.equal(result.disposable, 17000)
  assert.equal(result.maxPayment, 8500)
  assert.equal(result.targetPayment, 6800)
  assert.deepEqual(result.support, { count: 1, amount: 9000, ownDisposable: 8000, ownMaxPayment: 4000 })

  // Commitments above income add nothing, rather than taking from the borrowers.
  assert.equal(guarantorSupport({ ...client, guarantors: [guarantor({ kind: 'supporting', income: '2000' })] }).amount, 0)
  const unknown = { ...client, guarantors: [guarantor({ kind: 'supporting', income: '' })] }
  assert.ok(feasibility(unknown, limits, undefined, '2026-12-17').missing.includes('הכנסות והתחייבויות של הערב התומך'))
  assert.equal(feasibility(unknown, limits, undefined, '2026-12-17').disposable, 8000)
})

test('guarantors are validated, listed in data, documents and signing', () => {
  const client = { ...readyClient(), guarantors: [guarantor({ kind: 'supporting', relation: 'parent', ownsProperty: true, employment: 'pension' })] }
  assert.ok(validCrm(crmWith(client)))
  assert.equal(validCrm(crmWith({ ...client, guarantors: [guarantor({ kind: 'other' })] })), false)
  assert.equal(validCrm(crmWith({ ...client, guarantors: [guarantor(), guarantor(), guarantor()] })), false)

  const state = sectionStates(client).find(item => item.key === 'guarantors')
  assert.equal(state.value, 'ערב תומך')
  assert.deepEqual(state.missing, ['טלפון של ערב 1 · משה'])
  assert.equal(sectionStates(readyClient()).find(item => item.key === 'guarantors').value, 'אין ערב')

  assert.deepEqual(guarantorDocumentTitles(client), [
    'ערב 1 · משה: צילום תעודת זהות וספח', 'ערב 1 · משה: אישור על קצבת פנסיה',
    'ערב 1 · משה: דפי עו״ש ל־3 חודשים אחרונים', 'ערב 1 · משה: דוח נתוני אשראי',
  ])
  const listed = addGuarantorDocuments(client, 1)
  assert.equal(listed.documents.length, 4)
  assert.ok(listed.documents.every(item => item.stage === 'guarantor'))
  assert.equal(addGuarantorDocuments(listed, 2).documents.length, 4)
  assert.ok(validCrm(crmWith(listed)))

  assert.ok(signingChecklist(client).includes('הערב מגיע לחתימה עם תעודת זהות מקורית'))
  assert.ok(!signingChecklist(readyClient()).some(item => item.includes('ערב')))
})
