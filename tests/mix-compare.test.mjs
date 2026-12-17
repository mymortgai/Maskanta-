import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compareMixes } from '../src/calculations/mixCompare.ts'
import { blankClient } from '../src/storage/crm.ts'

const track = (type, share, rate, extra = {}) => ({ id: Math.round(Math.random() * 1e9) + 1, type, allocation: 'amount', share, months: '300', rate,
  useAnchor: false, anchor: '', margin: '0', reset: '60', repayment: 'annuity', grace: 'none', graceMonths: '0', ...extra })
const mix = tracks => ({ total: '900000', index: '0', tracks, scenarios: false, changeMonth: '13', rateIncrease: '2', indexIncrease: '2',
  custom: false, customIndex: '0', customRate: '0' })

const balanced = mix([track('fixed', '300000', '4.9'), track('indexed', '300000', '3.4'), track('prime', '300000', '5.5')])
const indexed = mix([track('indexed', '600000', '3.3'), track('prime', '300000', '5.4')])
const fixed = mix([track('fixed', '660000', '4.75'), track('prime', '240000', '5.5')])

function client(preferences) {
  const item = blankClient('דנה')
  item.application = { mixPreferences: preferences }
  return item
}
const items = [{ id: 'a', name: 'תמהיל 1', mix: balanced }, { id: 'b', name: 'תמהיל 2', mix: indexed }, { id: 'c', name: 'יציב', mix: fixed }]

test('mixes are compared in detail, with leaders and the fit to the client', () => {
  const result = compareMixes(items, client({ risk: 'stable', maxPayment: '5000' }), undefined, undefined, '2026-12-17')
  assert.equal(result.columns.length, 3)
  const [a, b, c] = result.columns
  assert.deepEqual(Object.values(a.parts).map(Math.round), [33, 33, 33, 0])
  assert.equal(a.tracks.length, 3)
  assert.equal(a.tracks[0].rate, '4.90%')
  assert.ok(Math.abs(a.tracks.reduce((sum, item) => sum + item.first, 0) - a.summary.first) < 0.01)

  assert.equal(result.leaders.stablest.name, 'יציב')
  assert.equal(result.leaders.sensitive.name, 'תמהיל 2')
  assert.equal(result.fit.name, 'יציב')
  assert.ok(c.pros.some(text => text.startsWith('הכי יציב')))
  assert.ok(c.pros.includes('אין הצמדה למדד'))
  assert.ok(c.cons.some(text => text.startsWith('73% קבוע לא צמוד')))
  assert.ok(b.cons.some(text => text.startsWith('67% צמוד למדד')))
  assert.ok(b.cons.includes('לא מתאים להעדפת הלקוח: יציבות'))
  assert.ok(b.cons.some(text => text.includes('עובר את ההחזר המרבי שהלקוח הגדיר')))
  assert.ok(a.pros.includes('פיזור מאוזן בין סוגי המסלולים'))
})

test('the client wishes and the preference for saving shape the result', () => {
  const saving = compareMixes(items, client({ risk: 'saving', avoidIndexed: true }), undefined, undefined, '2026-12-17')
  // The indexed mixes break the client's wish, so the fit comes from the mix without indexation.
  assert.equal(saving.fit.name, 'יציב')
  assert.ok(saving.columns[1].cons.includes('התמהיל כולל מסלולים צמודי מדד, והלקוח ביקש להימנע מהם'))
  const single = compareMixes([items[0]], client({}), undefined, undefined, '2026-12-17')
  assert.equal(single.fit, undefined)
  assert.equal(single.leaders.cheapest, undefined)
  assert.equal(compareMixes([{ id: 'x', name: 'x' }], client({}), undefined, undefined, '2026-12-17').columns.length, 0)
})
