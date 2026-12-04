import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decryptBackup, encryptBackup } from '../src/storage/backup.ts'
import { readVault } from '../src/storage/cases.ts'

const vault = { version: 1, entries: [{
  id: 'example', title: 'תרגול בדיקה', updated: 100,
  data: { kind: 'calculator', calculator: 'annuity', input: { principal: '100000', annualRate: '5', months: '120' } },
}] }
const password = 'local-test-passphrase'

test('encrypted backup round-trips Hebrew data with fresh randomness', async () => {
  const file = await encryptBackup(vault, password)
  assert.ok(!file.includes(vault.entries[0].title))
  assert.notEqual(file, await encryptBackup(vault, password))
  assert.deepEqual(await decryptBackup(file, password), vault)
  await assert.rejects(() => decryptBackup(file, 'incorrect-password'))
  const corrupt = JSON.parse(file)
  corrupt.content = (corrupt.content[0] === 'A' ? 'B' : 'A') + corrupt.content.slice(1)
  await assert.rejects(() => decryptBackup(JSON.stringify(corrupt), password))
  await assert.rejects(() => encryptBackup(vault, 'short'))
})

test('vault rejects incompatible versions, duplicate entries and invalid calculator kinds', () => {
  assert.throws(() => readVault({ ...vault, version: 2 }))
  assert.throws(() => readVault({ ...vault, entries: [...vault.entries, ...vault.entries] }))
  const entry = vault.entries[0]
  assert.throws(() => readVault({ version: 1, entries: [{ ...entry, data: { ...entry.data, calculator: 'unknown' } }] }))
})

test('encrypted backup restores optional calculation preferences and accepts older backups', async () => {
  const preferences = { bankRate: { rate: 4.5, source: 'בנק ישראל', date: '2026-11-22' }, target: 32, digits: 0 }
  const configured = { ...vault, preferences }
  assert.deepEqual(await decryptBackup(await encryptBackup(configured, password), password), configured)
  assert.deepEqual(readVault(vault), vault)
  assert.throws(() => readVault({ ...configured, preferences: { ...preferences, digits: 1 } }))
  assert.throws(() => readVault({ ...configured, preferences: { ...preferences, bankRate: { ...preferences.bankRate, date: '2026-02-29' } } }))
})

test('stored limits require a source and date and validate percentages and terms', () => {
  const limits = { sole: 75, replacement: 70, investment: 50, pti: 40, months: 300, variable: 65,
    source: 'מקור לבדיקה', date: '2026-11-22' }
  const configured = { ...vault, preferences: { digits: 2, limits } }
  assert.deepEqual(readVault(configured), configured)
  for (const change of [{ months: 24.5 }, { months: 361 }, { sole: 101 }, { pti: -1 }, { source: '' }]) {
    assert.throws(() => readVault({ ...configured, preferences: { digits: 2, limits: { ...limits, ...change } } }))
  }
})

test('attached offer files travel encrypted in the backup and are bound to their id', async () => {
  const { openBackup } = await import('../src/storage/backup.ts')
  const id = 'a'.repeat(32)
  const pdf = new TextEncoder().encode('%PDF-1.4 הצעת בנק לדוגמה')
  const file = await encryptBackup(vault, password, { [id]: pdf })
  assert.ok(!file.includes('PDF-1.4'))
  const opened = await openBackup(file, password)
  assert.deepEqual(opened.data, vault)
  assert.deepEqual([...opened.files[id]], [...pdf])
  const moved = JSON.parse(file)
  moved.files[0].id = 'b'.repeat(32)
  await assert.rejects(() => openBackup(JSON.stringify(moved), password))
  assert.deepEqual((await openBackup(await encryptBackup(vault, password), password)).files, {})
})
