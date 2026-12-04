const money = ([0, 2] as const).map(digits => new Intl.NumberFormat('he-IL', {
  style: 'currency', currency: 'ILS', minimumFractionDigits: digits, maximumFractionDigits: digits,
}))

export function formatMoney(value: number, digits: 0 | 2 = 2) {
  return money[digits === 0 ? 0 : 1].format(value)
}

// Formats a money field while typing: groups the whole part in thousands and keeps up to two decimals.
export function groupDigits(raw: string) {
  const clean = raw.replace(/[^\d.]/g, '')
  const dot = clean.indexOf('.')
  const whole = (dot === -1 ? clean : clean.slice(0, dot)).replace(/^0+(?=\d)/, '').slice(0, 13)
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return dot === -1 ? grouped : `${grouped || '0'}.${clean.slice(dot + 1).replace(/\./g, '').slice(0, 2)}`
}
