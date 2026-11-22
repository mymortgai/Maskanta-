const money = ([0, 2] as const).map(digits => new Intl.NumberFormat('he-IL', {
  style: 'currency', currency: 'ILS', minimumFractionDigits: digits, maximumFractionDigits: digits,
}))

export function formatMoney(value: number, digits: 0 | 2 = 2) {
  return money[digits === 0 ? 0 : 1].format(value)
}
