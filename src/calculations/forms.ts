import { bridgeLoan, compareOffers, earlyRepayment } from './advanced'
import type { Calculator } from '../catalog'
import { anchorRate, annuity, convertAnnualRate, equalPrincipal, financing, primeRate, rateStress, repaymentCapacity, familyCashFlow } from './mortgage'

type Field = { key: string; label: string; unit: string; optional?: boolean; signed?: boolean; whole?: boolean; max?: number; min?: number; group?: string }
type Result = { label: string; value: number; unit: 'money' | 'percent' | 'months' }
type Form = {
  fields: Field[]
  assumption: string
  marketSource?: boolean
  calculate: (values: Record<string, number>) => { results: Result[]; warning?: string; repaymentRatio?: number }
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

const term = (key: string, label: string): Field => ({ key, label, unit: 'חודשים', whole: true })
const rate = (key: string, label: string): Field => ({ ...percent(key, label), max: 100 })
const fixedComparison = 'הסימולציה משווה הלוואות בשפיצר, בריבית קבועה לא צמודה ובסכום קרן זהה. עמלות מוזנות בנפרד ומשולמות מראש. ההפרש מבוסס על סכומים נומינליים ללא היוון וללא ביטוח.'
export const forms: Record<Calculator['id'], Form> = {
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
    assumption: 'יחס מימון = הלוואה ÷ שווי מוכר לבנק. הון עצמי כולל = מחיר הנכס + הוצאות נלוות פחות הלוואה. שווי ומגבלת מימון לפי הקלט שלך. ההוצאות הן סכום הסעיפים שהוזנו. הוצאות ריקות מחושבות כ־0.',
    calculate({ price, recognized, loan, expenses = 0, legal = 0, broker = 0, purchaseTax = 0, renovation = 0, available, limit }) {
      const totalExpenses = expenses + legal + broker + purchaseTax + renovation
      const result = financing(price, recognized, loan, totalExpenses)
      const results = [
        percentResult('יחס מימון (LTV)', result.ltv),
        moneyResult('הון עצמי למחיר הרכישה', Math.max(0, result.purchaseEquity)),
        moneyResult('הון עצמי כולל הוצאות', Math.max(0, result.totalEquity)),
        moneyResult('סך הוצאות נלוות', totalExpenses),
      ]
      if (available !== undefined) {
        results.push(moneyResult('מימון נדרש לפי ההון הזמין', Math.max(0, price + totalExpenses - available)))
        results.push(moneyResult('פער מימון', Math.max(0, result.totalEquity - available)))
      }
      if (limit !== undefined) {
        const maxLoan = recognized * (limit / 100)
        results.push(moneyResult('מימון מרבי לפי המגבלה שהוזנה', maxLoan))
        results.push(moneyResult('הון עצמי מינימלי כולל הוצאות לפי המגבלה', Math.max(0, price + totalExpenses - maxLoan)))
      }
      const warnings = []
      if (limit !== undefined && result.ltv - limit > 1e-9) warnings.push('יחס המימון גבוה מהמגבלה שהזנת.')
      if (result.purchaseEquity < 0) warnings.push('סכום ההלוואה גבוה ממחיר הנכס.')
      return { results, warning: warnings.join(' ') }
    },
  },
  income: {
    fields: [
      amount('income', 'הכנסה חודשית מוכרת'), amount('commitments', 'התחייבויות חודשיות'),
      amount('payment', 'החזר חודשי'), { ...percent('target', 'יעד יחס החזר'), optional: true },
      { ...amount('familyIncome', 'הכנסה משפחתית חודשית בפועל'), optional: true, group: 'תזרים משפחתי בפועל' },
      { ...amount('familyExpenses', 'כל הוצאות המשפחה לפני ההחזר החדש'), optional: true, group: 'תזרים משפחתי בפועל' },
    ],
    assumption: 'הכנסה פנויה מוכרת = הכנסה מוכרת פחות התחייבויות. יחס החזר = החזר חודשי ÷ הכנסה פנויה מוכרת. התזרים המשפחתי מחושב בנפרד לפי הכנסה בפועל פחות כלל ההוצאות וההחזר החדש. הזן בהוצאות גם התחייבויות שממשיכות לאחר קבלת המשכנתא.',
    calculate({ income, commitments, payment, target, familyIncome, familyExpenses }) {
      const result = repaymentCapacity(income, commitments, payment)
      const results = [percentResult('יחס החזר (PTI)', result.pti), moneyResult('הכנסה פנויה מוכרת', result.disposable)]
      if (target !== undefined) results.push(moneyResult('החזר חודשי לפי היעד', result.disposable * (target / 100)))
      if ((familyIncome === undefined) !== (familyExpenses === undefined)) throw new RangeError('לתזרים משפחתי יש להזין גם הכנסה בפועל וגם הוצאות.')
      if (familyIncome !== undefined && familyExpenses !== undefined) {
        const cashFlow = familyCashFlow(familyIncome, familyExpenses, payment)
        results.push(moneyResult('תזרים משפחתי לפני ההחזר החדש', cashFlow.before))
        results.push(moneyResult('תזרים משפחתי אחרי ההחזר החדש', cashFlow.after))
      }
      return { results, repaymentRatio: result.pti, warning: target !== undefined && result.pti > target ? 'יחס ההחזר גבוה מהיעד שהזנת.' : undefined }
    },
  },
  prime: {
    marketSource: true,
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
  'effective-rate': {
    fields: [{ ...rate('nominal', 'ריבית שנתית נומינלית'), optional: true },
      { ...rate('effective', 'ריבית שנתית אפקטיבית'), optional: true },
      { key: 'periods', label: 'תקופות צבירה בשנה', unit: 'תקופות', whole: true, min: 1, max: 365 }],
    assumption: 'מלא שדה ריבית אחד. הריבית האפקטיבית = (1 + ריבית לתקופה) בחזקת מספר התקופות בשנה, פחות 1. ריבית נומינלית = ריבית לתקופה כפול מספר התקופות. לדוגמה, לצבירה חודשית הזן 12.',
    calculate({ nominal, effective, periods }) {
      if ((nominal === undefined) === (effective === undefined)) throw new RangeError('יש למלא רק ריבית נומינלית או רק ריבית אפקטיבית.')
      const result = convertAnnualRate(nominal ?? effective, periods, nominal === undefined ? 'effective' : 'nominal')
      return { results: [percentResult('ריבית שנתית אפקטיבית', result.effective),
        percentResult('ריבית שנתית נומינלית', result.nominal), percentResult('ריבית לתקופת צבירה', result.periodic)] }
    },
  },
  'anchor-rate': {
    marketSource: true,
    fields: [rate('anchor', 'ריבית עוגן שנתית'), { ...percent('margin', 'מרווח מסלול'), unit: 'נק׳ אחוז', signed: true }],
    assumption: 'ריבית מסלול = ריבית עוגן + מרווח בנקודות אחוז. אפשר להזין מרווח שלילי. העוגן מוזן ידנית לפי המקור שבחרת.',
    calculate({ anchor, margin }) {
      return { results: [percentResult('ריבית המסלול', anchorRate(anchor, margin))] }
    },
  },
  'rate-stress': {
    fields: [amount('principal', 'סכום הלוואה או יתרה'), rate('baseRate', 'ריבית התחלתית שנתית'),
      rate('highRate', 'ריבית שנתית גבוהה לבדיקה'), term('months', 'תקופה בחודשים'), amount('income', 'הכנסה חודשית מוכרת'),
      amount('commitments', 'התחייבויות חודשיות'), { ...percent('target', 'יעד יחס החזר'), optional: true }],
    assumption: 'סימולציית שפיצר בשתי ריביות על אותה קרן ותקופה, ללא הצמדה, עמלות או ביטוח. יחס החזר מבוסס על הכנסה מוכרת פחות התחייבויות, לפי הנתונים שהוזנו.',
    calculate({ principal, baseRate, highRate, months, income, commitments, target }) {
      const result = rateStress(principal, baseRate, highRate, months, income, commitments)
      return { results: [moneyResult('החזר חודשי בריבית גבוהה', result.stressed), moneyResult('החזר חודשי בסיסי', result.base),
        moneyResult('תוספת להחזר החודשי', result.increase), percentResult('יחס החזר בתרחיש', result.stressedPti),
        percentResult('יחס החזר בסיסי', result.basePti)],
        repaymentRatio: result.stressedPti, warning: target !== undefined && result.stressedPti > target ? 'יחס ההחזר בתרחיש גבוה מהיעד שהזנת.' : undefined }
    },
  },
  refinance: {
    fields: [amount('principal', 'יתרת קרן לסילוק'), rate('oldRate', 'ריבית שנתית קיימת'),
      term('oldMonths', 'חודשים שנותרו בהלוואה הקיימת'), rate('newRate', 'ריבית שנתית חדשה'),
      term('newMonths', 'תקופה חדשה בחודשים'), amount('fee', 'עמלת פירעון מוקדם'), amount('otherFees', 'עלויות מחזור נוספות')],
    assumption: fixedComparison + ' הזן עמלות ועלויות מהצעת הבנק. הזן 0 אם אין עלות.',
    calculate({ principal, oldRate, oldMonths, newRate, newMonths, fee, otherFees }) {
      const result = compareOffers(principal, { rate: oldRate, months: oldMonths, fees: 0 },
        { rate: newRate, months: newMonths, fees: fee + otherFees })
      return { results: [moneyResult('הפרש לטובת המחזור', result.difference),
        moneyResult('החזר חודשי קיים', result.paymentA), moneyResult('החזר חודשי חדש', result.paymentB),
        moneyResult('סך תשלומים שנותרו במסלול הקיים', result.totalA), moneyResult('סך תשלומים במחזור כולל עלויות', result.totalB)] }
    },
  },
  'early-repayment': {
    fields: [amount('principal', 'יתרת קרן לסילוק'), rate('annualRate', 'ריבית שנתית נומינלית'),
      term('months', 'חודשים שנותרו'), amount('prepaid', 'סכום פירעון לקרן'), amount('fee', 'עמלת פירעון מוקדם')],
    assumption: 'פירעון בתחילת התקופה שנותרה בהלוואת שפיצר קבועה לא צמודה. במסלול הקיצור ממשיכים בהחזר המקורי עד התשלום האחרון. החיסכון הנומינלי כולל את עמלת הפירעון שהוזנה.',
    calculate({ principal, annualRate, months, prepaid, fee }) {
      const result = earlyRepayment(principal, annualRate, months, prepaid, fee)
      return { results: [moneyResult('יתרת קרן לאחר פירעון', result.balance),
        moneyResult('החזר לפני פירעון', result.currentPayment), moneyResult('החזר מופחת באותה תקופה', result.reducedPayment),
        { label: 'תקופה מקוצרת', value: result.shortenedMonths, unit: 'months' },
        moneyResult('חיסכון נטו בקיצור תקופה', result.shorterSaving),
        moneyResult('חיסכון נטו בהקטנת החזר', result.lowerPaymentSaving)] }
    },
  },
  bridge: {
    fields: [amount('purchase', 'מחיר הדירה החליפית'), amount('costs', 'הוצאות רכישה'),
      amount('equity', 'הון עצמי זמין לפני המכירה'), amount('mortgage', 'משכנתא קבועה לרכישה'),
      amount('proceeds', 'תמורה צפויה ממכירת הדירה'), amount('saleBalance', 'יתרת חוב על הדירה הנמכרת'),
      amount('saleCosts', 'הוצאות מכירה'), rate('annualRate', 'ריבית גישור שנתית נומינלית'),
      term('months', 'מספר חודשי גישור'), amount('fees', 'עמלות גישור')],
    assumption: 'גישור בריבית קבועה לא צמודה. הריבית משולמת בכל חודש, הקרן בחודש האחרון והעמלות בנפרד. התמורה נטו היא מחיר המכירה פחות חוב והוצאות מכירה. הזן מסים והוצאות לפי הנתונים שבידך.',
    calculate({ purchase, costs, equity, mortgage, proceeds, saleBalance, saleCosts, annualRate, months, fees }) {
      const result = bridgeLoan(purchase, costs, equity, mortgage, proceeds, saleBalance, saleCosts, annualRate, months, fees)
      return { results: [moneyResult('סכום הגישור הנדרש', result.amount), moneyResult('ריבית חודשית', result.interestPayment),
        moneyResult('תשלום בחודש האחרון', result.lastPayment), moneyResult('עלות ריבית ועמלות', result.cost),
        moneyResult('תמורה נטו צפויה מהמכירה', result.netSale), moneyResult('פער מימון בתום הגישור', result.saleShortfall)],
        warning: result.saleShortfall > 0 ? 'התמורה נטו נמוכה מסכום הקרן הדרוש בסוף הגישור.' : undefined }
    },
  },
  'bank-offers': {
    fields: [amount('principal', 'סכום הלוואה משותף'), rate('rateA', 'ריבית שנתית · הצעה א׳'),
      term('monthsA', 'תקופה בחודשים · הצעה א׳'), amount('feesA', 'עלויות חד־פעמיות · הצעה א׳'),
      rate('rateB', 'ריבית שנתית · הצעה ב׳'), term('monthsB', 'תקופה בחודשים · הצעה ב׳'),
      amount('feesB', 'עלויות חד־פעמיות · הצעה ב׳')],
    assumption: fixedComparison + ' ההפרש הוא סך הצעה א׳ פחות סך הצעה ב׳.',
    calculate({ principal, rateA, monthsA, feesA, rateB, monthsB, feesB }) {
      const result = compareOffers(principal, { rate: rateA, months: monthsA, fees: feesA },
        { rate: rateB, months: monthsB, fees: feesB })
      return { results: [moneyResult('הפרש כולל · א׳ פחות ב׳', result.difference),
        moneyResult('החזר חודשי · א׳', result.paymentA), moneyResult('החזר חודשי · ב׳', result.paymentB),
        moneyResult('סך תשלומים כולל עלויות · א׳', result.totalA), moneyResult('סך תשלומים כולל עלויות · ב׳', result.totalB)] }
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
    const value = Number(raw.replace(/,/g, ''))
    if (!valid || !Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
      errors[field.key] = 'יש להזין מספר בטווח תקין.'
    } else if (!field.signed && value < 0) {
      errors[field.key] = 'יש להזין מספר שאינו שלילי.'
    } else if (field.whole && (!Number.isInteger(value) || value < (field.min ?? 1) || value > (field.max ?? 360))) {
      errors[field.key] = `יש להזין ${field.min ?? 1} עד ${field.max ?? 360} ${field.unit} שלמים.`
    } else if ((field.key === 'limit' || field.key === 'target') && value > 100) {
      errors[field.key] = 'יש להזין אחוז בין 0 ל־100.'
    } else if (field.max !== undefined && value > field.max) {
      errors[field.key] = 'יש להזין ריבית בין 0 ל־100.'
    } else if (field.key === 'recognized' && value === 0) {
      errors[field.key] = 'יש להזין שווי גדול מאפס.'
    } else {
      values[field.key] = value
    }
  }
  return { values, errors }
}
