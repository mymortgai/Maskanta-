import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mixBrief, preferredMonths, trackShares } from '../src/calculations/mixBrief.ts'
import { blankClient, validCrm } from '../src/storage/crm.ts'

const limits = { sole: 75, replacement: 70, investment: 50, pti: 50, months: 360, source: 'test', date: '2026-06-30' }
const track = (type, share, months = '300', rate = '4') => ({
  id: 1, type, allocation: 'amount', share, months, rate, useAnchor: false, anchor: '', margin: '0', reset: '60',
  repayment: 'annuity', grace: 'none', graceMonths: '0',
})

function client(preferences) {
  const item = blankClient('נועה')
  item.price = '1400000'
  item.loan = '900000'
  item.borrowers[0] = { ...item.borrowers[0], income: '16000', commitments: '0' }
  item.application = { propertyType: 'sole', mixPreferences: preferences }
  return item
}

test('the preferred term becomes the months of a new mix', () => {
  assert.equal(preferredMonths({ termYears: '25' }), '300')
  assert.equal(preferredMonths({}), '360')
  assert.equal(preferredMonths(undefined), '360')
})

test('track shares count indexed and prime amounts', () => {
  const shares = trackShares({ total: '900,000', tracks: [track('prime', '400000'), track('indexed', '300000', '360'), track('fixed', '200000')] })
  assert.equal(Math.round(shares.prime), 44)
  assert.equal(Math.round(shares.indexed), 33)
  assert.equal(shares.longestMonths, 360)
  assert.equal(trackShares({ total: '900000', tracks: [track('prime', '')] }), undefined)
})

test('the brief warns when the mix goes against what the client asked for', () => {
  const mix = { total: '900000', index: '0', tracks: [track('prime', '400000'), track('indexed', '500000', '360')] }
  const brief = mixBrief(client({ desiredPayment: '4000', maxPayment: '4400', termYears: '25', risk: 'stable', avoidIndexed: true, limitPrime: true }),
    mix, limits, undefined, '2026-12-17')
  assert.equal(brief.allowed, 8000)
  assert.ok(brief.first > 4400)
  assert.deepEqual(brief.warnings, [
    'ההחזר הראשון בתמהיל גבוה מההחזר המקסימלי שהלקוח הגדיר.',
    'התמהיל כולל מסלולים צמודי מדד, והלקוח ביקש להימנע מהם.',
    'חלק הפריים בתמהיל גבוה משליש, והלקוח ביקש להגביל אותו.',
    'התקופה הארוכה בתמהיל היא 30 שנים, והלקוח ביקש 25.',
  ])
  assert.deepEqual(brief.missing, [])
  const asks = mixBrief(client({ desiredPayment: '9000', maxPayment: '8500' }), undefined, limits, undefined, '2026-12-17')
  assert.deepEqual(asks.warnings, ['ההחזר הרצוי גבוה מההחזר המקסימלי שהלקוח הגדיר.', 'ההחזר שהלקוח ביקש גבוה מההחזר המרבי לפי ההכנסה הפנויה.'])
  assert.deepEqual(asks.missing, ['תקופה רצויה', 'העדפת סיכון'])
})

test('stored mix preferences are checked', () => {
  const good = client({
    desiredPayment: '4000', termYears: '30', risk: 'balanced', changes: ['early', 'sale'], changeNotes: 'מכירה ב־2028',
    bridge: { amount: '500000', months: '12' }, refinance: { tracks: [{ kind: 'פריים', balance: '300000', rate: '5.1', monthsLeft: '240' }] },
  })
  const crm = item => ({ clients: [item], meetings: [], tasks: [], proposals: [] })
  assert.equal(validCrm(crm(good)), true)
  for (const broken of [{ termYears: '31' }, { risk: 'wild' }, { changes: ['early', 'early'] }, { bridge: { amount: 'x', months: '' } },
    { refinance: { tracks: [{ kind: '', balance: '', rate: '123', monthsLeft: '' }] } }]) {
    assert.equal(validCrm(crm(client({ ...good.application.mixPreferences, ...broken }))), false)
  }
})
