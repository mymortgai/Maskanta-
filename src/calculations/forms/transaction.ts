import { financing } from '../mortgage.ts'
import { purchaseTax, purchaseTaxTable } from '../tax.ts'
import { amount, moneyResult, percent, percentResult, type FormGroup } from './shared.ts'

export const transactionForms = {
  financing: {
    fields: [
      amount('price', 'מחיר הנכס'), amount('recognized', 'שווי מוכר לבנק'), amount('loan', 'סכום הלוואה'),
      { ...amount('legal', 'שכר טרחת עורך דין'), optional: true, group: 'הוצאות נלוות לרכישה' },
      { ...amount('broker', 'דמי תיווך'), optional: true, group: 'הוצאות נלוות לרכישה' },
      { ...amount('purchaseTax', 'מס רכישה'), optional: true, group: 'הוצאות נלוות לרכישה' },
      { ...amount('renovation', 'שיפוץ'), optional: true, group: 'הוצאות נלוות לרכישה' },
      { ...amount('expenses', 'הוצאות נלוות נוספות'), optional: true, group: 'הוצאות נלוות לרכישה' },
      { ...amount('available', 'הון עצמי זמין'), optional: true },
      { ...percent('limit', 'מגבלת מימון לבדיקה'), optional: true },
    ],
    assumption: 'יחס מימון = הלוואה ÷ הנמוך מבין מחיר הנכס לשווי המוכר לבנק (שומה), כמקובל בהוראה 329. הון עצמי כולל = מחיר הנכס + הוצאות נלוות פחות הלוואה. שווי ומגבלת מימון לפי הקלט שלך. ההוצאות הן סכום הסעיפים שהוזנו. הוצאות ריקות מחושבות כ־0.',
    calculate({ price, recognized, loan, expenses = 0, legal = 0, broker = 0, purchaseTax = 0, renovation = 0, available, limit }) {
      const totalExpenses = expenses + legal + broker + purchaseTax + renovation
      const result = financing(price, recognized, loan, totalExpenses)
      const results = [
        percentResult('יחס מימון (LTV)', result.ltv),
        moneyResult('בסיס לחישוב יחס המימון', result.base),
        moneyResult('הון עצמי למחיר הרכישה', Math.max(0, result.purchaseEquity)),
        moneyResult('הון עצמי כולל הוצאות', Math.max(0, result.totalEquity)),
        moneyResult('סך הוצאות נלוות', totalExpenses),
      ]
      if (available !== undefined) {
        results.push(moneyResult('מימון נדרש לפי ההון הזמין', Math.max(0, price + totalExpenses - available)))
        results.push(moneyResult('פער מימון', Math.max(0, result.totalEquity - available)))
      }
      if (limit !== undefined) {
        const maxLoan = result.base * (limit / 100)
        results.push(moneyResult('מימון מרבי לפי המגבלה שהוזנה', maxLoan))
        results.push(moneyResult('הון עצמי מינימלי כולל הוצאות לפי המגבלה', Math.max(0, price + totalExpenses - maxLoan)))
      }
      const warnings = []
      if (limit !== undefined && result.ltv - limit > 1e-9) warnings.push('יחס המימון גבוה מהמגבלה ששימשה לחישוב.')
      if (price > 0 && recognized > price) warnings.push('השווי שהוזן גבוה ממחיר הנכס, ולכן יחס המימון חושב לפי מחיר הנכס.')
      if (result.purchaseEquity < 0) warnings.push('סכום ההלוואה גבוה ממחיר הנכס.')
      return { results, warning: warnings.join(' ') }
    },
  },
  'purchase-tax': {
    fields: [amount('price', 'מחיר הדירה')],
    assumption: `מס רכישה לפי מדרגות לדירת מגורים: דירה יחידה פטורה עד ${purchaseTaxTable.sole[0][0].toLocaleString('he-IL')} ₪ ומעליה 3.5%, 5%, 8% ו־10% לפי המדרגות. דירה נוספת: 8% עד ${purchaseTaxTable.additional[0][0].toLocaleString('he-IL')} ₪ ו־10% מעל לכך. המדרגות הוקפאו עד ${purchaseTaxTable.validUntil.split('-').reverse().join('.')}. המחשבון אינו כולל הקלות לעולים, לנכים, לדירה חליפית שנמכרת תוך 18 חודשים או לקבוצות זכאות אחרות. יש לאמת מול מחשבון רשות המסים.`,
    calculate({ price }) {
      const sole = purchaseTax(price, purchaseTaxTable.sole)
      const additional = purchaseTax(price, purchaseTaxTable.additional)
      const expired = new Date().toISOString().slice(0, 10) > purchaseTaxTable.validUntil
      return {
        results: [
          moneyResult('מס רכישה · דירה יחידה', sole.tax),
          percentResult('שיעור מס אפקטיבי · דירה יחידה', sole.effectiveRate),
          moneyResult('מס רכישה · דירה נוספת', additional.tax),
          percentResult('שיעור מס אפקטיבי · דירה נוספת', additional.effectiveRate),
        ],
        warning: expired ? 'תוקף המדרגות שבמחשבון הסתיים. יש לבדוק את המדרגות העדכניות ברשות המסים.' : undefined,
      }
    },
  },
} satisfies FormGroup
