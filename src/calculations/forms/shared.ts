import type { Calculator } from '../../catalog.ts'

export type Field = { key: string; label: string; unit: string; optional?: boolean; signed?: boolean; whole?: boolean; max?: number; min?: number; group?: string }
export type Result = { label: string; value: number; unit: 'money' | 'percent' | 'months' }
export type Form = {
  fields: Field[]
  assumption: string
  marketSource?: boolean
  calculate: (values: Record<string, number>) => { results: Result[]; warning?: string; repaymentRatio?: number }
}
export type FormGroup = Partial<Record<Calculator['id'], Form>>

export const amount = (key: string, label: string): Field => ({ key, label, unit: '₪' })
export const percent = (key: string, label: string): Field => ({ key, label, unit: '%' })
export const moneyResult = (label: string, value: number): Result => ({ label, value, unit: 'money' })
export const percentResult = (label: string, value: number): Result => ({ label, value, unit: 'percent' })

export const loanFields = [
  amount('principal', 'סכום הלוואה'),
  percent('annualRate', 'ריבית שנתית נומינלית'),
  { key: 'months', label: 'תקופה בחודשים', unit: 'חודשים', whole: true },
]
export const loanAssumption = 'ריבית חודשית = ריבית שנתית נומינלית ÷ 12. הריבית קבועה לכל התקופה. התקופה במחשבון זה מוגבלת ל־360 חודשים. הסכומים לפני הצמדה, עמלות וביטוח.'

export const term = (key: string, label: string): Field => ({ key, label, unit: 'חודשים', whole: true })
export const rate = (key: string, label: string): Field => ({ ...percent(key, label), max: 100 })
export const fixedComparison = 'הסימולציה משווה הלוואות בשפיצר, בריבית קבועה לא צמודה ובסכום קרן זהה. עמלות מוזנות בנפרד ומשולמות מראש. ההפרש מבוסס על סכומים נומינליים ללא היוון וללא ביטוח.'
