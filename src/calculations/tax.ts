// Purchase tax brackets for residential apartments. The brackets in force since 16.1.2024
// are frozen until 15.1.2028, so they are valid only up to that date.
export const purchaseTaxTable = {
  source: 'רשות המסים · מדרגות מס רכישה לדירת מגורים',
  validUntil: '2028-01-15',
  sole: [[1_978_745, 0], [2_347_040, 3.5], [6_055_070, 5], [20_183_565, 8], [Infinity, 10]],
  additional: [[6_055_070, 8], [Infinity, 10]],
} as const

type Brackets = readonly (readonly [number, number])[]

export function purchaseTax(price: number, brackets: Brackets) {
  if (!Number.isFinite(price) || price < 0) throw new RangeError('מחיר הדירה חייב להיות מספר שאינו שלילי.')
  let tax = 0
  let lower = 0
  for (const [upper, rate] of brackets) {
    if (price <= lower) break
    tax += (Math.min(price, upper) - lower) * rate / 100
    lower = upper
  }
  return { tax, effectiveRate: price > 0 ? tax / price * 100 : 0 }
}
