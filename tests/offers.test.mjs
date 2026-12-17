import assert from 'node:assert/strict'
import { test } from 'node:test'
import { extraCosts, leaders, offerColumns, rateRows, stressPeak } from '../src/calculations/offerComparison.ts'
import { validCrm } from '../src/storage/crm.ts'

const track = (type, share, rate, extra = {}) => ({
  id: 1, type, allocation: 'amount', share, months: '360', rate, useAnchor: false, anchor: '', margin: '0', reset: '60',
  repayment: 'annuity', grace: 'none', graceMonths: '0', ...extra,
})
const mix = tracks => ({ total: '900000', index: '0', tracks, scenarios: false, changeMonth: '13', rateIncrease: '2', indexIncrease: '2',
  custom: false, customIndex: '0', customRate: '0' })
const proposal = (id, bank, tracks, more = {}) => ({ id, clientId: 'c', bank, status: 'received', notes: '', updated: 1, mix: mix(tracks), ...more })

const requested = proposal('r', '', [track('prime', '450000', '5'), track('fixed', '450000', '5')])
const a = proposal('a', 'בנק א', [track('prime', '450000', '', { useAnchor: true, anchor: '3.25', margin: '-0.6' }), track('fixed', '450000', '4.8')],
  { costs: { opening: '3000', insurance: '100' }, conditions: 'העברת משכורת' })
const b = proposal('b', 'בנק ב', [track('prime', '450000', '4.3'), track('fixed', '450000', '5.1')])

test('extra costs add fees and insurance for every month', () => {
  assert.equal(extraCosts({ opening: '3000', appraisal: '1500', insurance: '100' }, 360), 40500)
  assert.equal(extraCosts(undefined, 360), undefined)
  assert.equal(extraCosts({}, 360), undefined)
})

test('columns mark the requested mix and add costs to the total', () => {
  const columns = offerColumns(requested, [a, b])
  assert.deepEqual(columns.map(column => [column.bank, column.requested]), [['שהוגש', true], ['בנק א', false], ['בנק ב', false]])
  assert.equal(columns[1].extra, 3000 + 100 * 360)
  assert.equal(Math.round(columns[1].totalCost - columns[1].summary.total), 39000)
  assert.equal(columns[1].conditions, 'העברת משכורת')
  assert.ok(columns[2].stressPeak > columns[2].summary.peak)
})

test('rates are matched track by track, with the prime margin', () => {
  const rows = rateRows(offerColumns(requested, [a, b]))
  assert.deepEqual(rows.map(row => row.label), ['פריים', 'קל״צ · קבועה לא צמודה'])
  assert.equal(rows[0].cells[1].margin, -0.6)
  assert.equal(rows[0].best, 4.15)
  assert.equal(rows[1].best, 4.8)
})

test('leaders leave out the requested mix', () => {
  const lead = leaders(offerColumns(requested, [a, b]))
  // Only one offer has costs, so no bank leads on total cost.
  assert.deepEqual(lead.map(item => item.label), ['ההחזר הראשון הנמוך ביותר', 'ההחזר המרבי הנמוך ביותר בתרחיש קיצון'])
  assert.equal(offerColumns(requested, [a, b])[2].totalCost, undefined)
  assert.equal(lead[0].bank, 'בנק א')
  assert.deepEqual(leaders(offerColumns(requested, [a])), [])
})

test('a stress peak needs a complete mix', () => {
  assert.equal(stressPeak(mix([track('prime', '', '4')])), undefined)
})

test('stored offer costs and conditions are checked', () => {
  const crm = proposals => ({ clients: [], meetings: [], tasks: [], proposals })
  const valid = () => true
  assert.equal(validCrm(crm([a]), valid), true)
  assert.equal(validCrm(crm([{ ...a, costs: { opening: '-1' } }]), valid), false)
  assert.equal(validCrm(crm([{ ...a, conditions: 'x'.repeat(501) }]), valid), false)
})
