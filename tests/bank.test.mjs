import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PageStructureError, readDirectiveDetails, readRateText, staleDays } from '../src/storage/bankParse.ts'

test('the official rate is read only from a single well-formed value', () => {
  assert.equal(readRateText([' 4.25% ']), 4.25)
  assert.equal(readRateText(['3 %']), 3)
  for (const texts of [[], ['4.25%', '4%'], ['4.25'], ['abc%'], ['425%']]) {
    assert.throws(() => readRateText(texts), PageStructureError)
  }
})

test('directive metadata requires number 329, a real date and a media PDF', () => {
  const details = 'מספר הוראה: 329 תאריך פרסום: 30/06/2026'
  assert.deepEqual(readDirectiveDetails('/media/ez4npagt/329.pdf', details), { path: '/media/ez4npagt/329.pdf', published: '2026-06-30' })
  assert.throws(() => readDirectiveDetails('/media/ez4npagt/329.pdf', 'מספר הוראה: 3290 תאריך פרסום: 30/06/2026'), PageStructureError)
  assert.throws(() => readDirectiveDetails('/media/ez4npagt/329.pdf', 'מספר הוראה: 329 תאריך פרסום: 31/02/2026'), PageStructureError)
  assert.throws(() => readDirectiveDetails('https://evil.example/329.pdf', details), PageStructureError)
})

test('a rate is stale only after the threshold', () => {
  const now = Date.parse('2026-12-01T00:00:00Z')
  assert.equal(staleDays('2026-11-01T00:00:00Z', now), undefined)
  assert.equal(staleDays('2026-10-01T00:00:00Z', now), 61)
})
