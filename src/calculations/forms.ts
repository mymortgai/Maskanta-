import type { Calculator } from '../catalog'
import { annuity, equalPrincipal, financing, primeRate, repaymentCapacity } from './mortgage'

type Field = { key: string; label: string; unit: string; optional?: boolean; signed?: boolean; whole?: boolean }
type Result = { label: string; value: number; unit: 'money' | 'percent' }
type Form = {
  fields: Field[]
  assumption: string
  calculate: (values: Record<string, number>) => { results: Result[]; warning?: string }
}

const amount = (key: string, label: string): Field => ({ key, label, unit: '₪' })
const percent = (key: string, label: string): Field => ({ key, label, unit: '%' })
const moneyResult = (label: string, value: number): Result => ({ label, value, unit: 'money' })
const percentResult = (label: string, value: number): Result => ({ label, value, unit: 'percent' })

const loanFields = [
  amount('principal', 'סכום הלוואה'),
  percent('annualRate', 'ריבית שנתית נומינלית'),
  { key: 'months', label: 'תקופה בחודשים', unit: 'חודשים', whole: true },
]
const loanAssumption = 'ריבית חודשית = ריבית שנתית נומינלית ÷ 12. הריבית קבועה לכל התקופה. התקופה במחשבון זה מוגבלת ל־360 חודשים. הסכומים לפני הצמדה, עמלות וביטוח.'

export const forms: Record<Calculator['id'], Form> = {
  financing: {
    fields: [
      amount('price', 'מחיר הנכס'), amount('recognized', 'שווי מוכר לבנק'), amount('loan', 'סכום הלוואה'),
      { ...amount('expenses', 'הוצאות נלוות'), optional: true },
      { ...amount('available', 'הון עצמי זמין'), optional: true },
      { ...percent('limit', 'מגבלת מימון לבדיקה'), optional: true },
    ],
    assumption: 'יחס מימון = הלוואה ÷ שווי מוכר לבנק. הון עצמי כולל = מחיר הנכס + הוצאות נלוות פחות הלוואה. שווי ומגבלת מימון לפי הקלט שלך. הוצאות ריקות מחושבות כ־0.',
    calculate({ price, recognized, loan, expenses = 0, available, limit }) {
      const result = financing(price, recognized, loan, expenses)
      const results = [
        percentResult('יחס מימון (LTV)', result.ltv),
        moneyResult('הון עצמי למחיר הרכישה', Math.max(0, result.purchaseEquity)),
        moneyResult('הון עצמי כולל הוצאות', Math.max(0, result.totalEquity)),
      ]
      if (available !== undefined) {
        results.push(moneyResult('מימון נדרש לפי ההון הזמין', Math.max(0, price + expenses - available)))
        results.push(moneyResult('פער מימון', Math.max(0, result.totalEquity - available)))
      }
      if (limit !== undefined) {
        const maxLoan = recognized * (limit / 100)
        results.push(moneyResult('מימון מרבי לפי המגבלה שהוזנה', maxLoan))
        results.push(moneyResult('הון עצמי מינימלי כולל הוצאות לפי המגבלה', Math.max(0, price + expenses - maxLoan)))
      }
      const warnings = []
      if (limit !== undefined && result.ltv > limit) warnings.push('יחס המימון גבוה מהמגבלה שהזנת.')
      if (result.purchaseEquity < 0) warnings.push('סכום ההלוואה גבוה ממחיר הנכס.')
      return { results, warning: warnings.join(' ') }
    },
  },
  income: {
    fields: [
      amount('income', 'הכנסה חודשית מוכרת'), amount('commitments', 'התחייבויות חודשיות'),
      amount('payment', 'החזר חודשי'), { ...percent('target', 'יעד יחס החזר'), optional: true },
    ],
    assumption: 'הכנסה פנויה מוכרת = הכנסה מוכרת פחות התחייבויות. יחס החזר = החזר חודשי ÷ הכנסה פנויה מוכרת. החישוב מבוסס על הנתונים המוכרים שהזנת.',
    calculate({ income, commitments, payment, target }) {
      const result = repaymentCapacity(income, commitments, payment)
      const results = [percentResult('יחס החזר (PTI)', result.pti), moneyResult('הכנסה פנויה מוכרת', result.disposable)]
      if (target !== undefined) results.push(moneyResult('החזר חודשי לפי היעד', result.disposable * (target / 100)))
      return { results, warning: target !== undefined && result.pti > target ? 'יחס ההחזר גבוה מהיעד שהזנת.' : undefined }
    },
  },
  prime: {
    fields: [percent('bankRate', 'ריבית בנק ישראל'), { ...percent('margin', 'מרווח מסלול'), unit: 'נק׳ אחוז', signed: true }],
    assumption: 'ריבית פריים = ריבית בנק ישראל + 1.5 נקודות אחוז. ריבית המסלול = פריים + המרווח. ריבית בנק ישראל מוזנת ידנית כהנחת סימולציה.',
    calculate({ bankRate, margin }) {
      const result = primeRate(bankRate, margin)
      return { results: [percentResult('ריבית המסלול', result.trackRate), percentResult('ריבית פריים', result.prime)] }
    },
  },
  annuity: {
    fields: loanFields,
    assumption: 'בשפיצר התשלום אחיד ומחושב לפי A = P×r / (1−(1+r)^(-n)), כאשר P היא הקרן, r הריבית החודשית ו־n מספר החודשים. בריבית אפס מחלקים את הקרן במספר החודשים. ' + loanAssumption,
    calculate({ principal, annualRate, months }) {
      const result = annuity(principal, annualRate, months)
      return { results: [moneyResult('החזר חודשי', result.payment), moneyResult('סך ריבית', result.interest), moneyResult('סך תשלומים', result.total)] }
    },
  },
  'equal-principal': {
    fields: loanFields,
    assumption: 'קרן חודשית = סכום הלוואה ÷ מספר החודשים. הריבית בכל חודש מחושבת על יתרת הקרן בתחילתו. ' + loanAssumption,
    calculate({ principal, annualRate, months }) {
      const result = equalPrincipal(principal, annualRate, months)
      return { results: [
        moneyResult('החזר ראשון', result.firstPayment), moneyResult('החזר אחרון', result.lastPayment),
        moneyResult('קרן חודשית', result.monthlyPrincipal), moneyResult('סך ריבית', result.interest),
        moneyResult('סך תשלומים', result.total),
      ] }
    },
  },
}

export function validate(form: Form, input: Record<string, string>) {
  const values: Record<string, number> = {}
  const errors: Record<string, string> = {}
  for (const field of form.fields) {
    const raw = (input[field.key] ?? '').trim()
    if (!raw) {
      if (!field.optional) errors[field.key] = 'יש להזין ערך.'
      continue
    }

    // Accept plain decimals or correctly grouped thousands (including pasted amounts).
    const valid = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw)
    const value = Number(raw.replaceAll(',', ''))
    if (!valid || !Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
      errors[field.key] = 'יש להזין מספר בטווח תקין.'
    } else if (!field.signed && value < 0) {
      errors[field.key] = 'יש להזין מספר שאינו שלילי.'
    } else if (field.whole && (!Number.isInteger(value) || value < 1 || value > 360)) {
      errors[field.key] = 'יש להזין 1 עד 360 חודשים שלמים.'
    } else if ((field.key === 'limit' || field.key === 'target') && value > 100) {
      errors[field.key] = 'יש להזין אחוז בין 0 ל־100.'
    } else if (field.key === 'recognized' && value === 0) {
      errors[field.key] = 'יש להזין שווי גדול מאפס.'
    } else {
      values[field.key] = value
    }
  }
  return { values, errors }
}
