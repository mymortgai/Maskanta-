import { familyCashFlow, rateStress, repaymentCapacity } from '../mortgage.ts'
import { amount, moneyResult, percent, percentResult, rate, term, type FormGroup } from './shared.ts'

export const incomeForms = {
  income: {
    fields: [
      amount('income', 'הכנסה חודשית מוכרת'), amount('commitments', 'התחייבויות חודשיות'),
      amount('payment', 'החזר חודשי'), { ...percent('target', 'יעד יחס החזר'), optional: true },
      { ...amount('familyIncome', 'הכנסה משפחתית חודשית בפועל'), optional: true, group: 'תזרים משפחתי בפועל' },
      { ...amount('familyExpenses', 'כל הוצאות המשפחה לפני ההחזר החדש'), optional: true, group: 'תזרים משפחתי בפועל' },
    ],
    assumption: 'הכנסה פנויה מוכרת = הכנסה מוכרת פחות התחייבויות. יחס החזר = החזר חודשי ÷ הכנסה פנויה מוכרת. יחס החזר כולל = (החזר המשכנתא + ההתחייבויות) ÷ ההכנסה המוכרת, כפי שבנקים רבים בודקים. בתוספת למשכנתא קיימת יש לכלול בהחזר החודשי גם את החזר המשכנתא הקיימת (הוראה 329, מ־1.10.2026). הוראה 329 מגבילה את יחס ההחזר ל־50%, ומעל 40% בנקים רבים מחמירים. התזרים המשפחתי מחושב בנפרד לפי הכנסה בפועל פחות כלל ההוצאות וההחזר החדש. הזן בהוצאות גם התחייבויות שממשיכות לאחר קבלת המשכנתא.',
    calculate({ income, commitments, payment, target, familyIncome, familyExpenses }) {
      const result = repaymentCapacity(income, commitments, payment)
      const results = [percentResult('יחס החזר (PTI)', result.pti), moneyResult('הכנסה פנויה מוכרת', result.disposable)]
      if (commitments > 0) results.push(percentResult('יחס החזר כולל התחייבויות', (payment + commitments) / income * 100))
      if (target !== undefined) results.push(moneyResult('החזר חודשי לפי היעד', result.disposable * (target / 100)))
      if ((familyIncome === undefined) !== (familyExpenses === undefined)) throw new RangeError('לתזרים משפחתי יש להזין גם הכנסה בפועל וגם הוצאות.')
      if (familyIncome !== undefined && familyExpenses !== undefined) {
        const cashFlow = familyCashFlow(familyIncome, familyExpenses, payment)
        results.push(moneyResult('תזרים משפחתי לפני ההחזר החדש', cashFlow.before))
        results.push(moneyResult('תזרים משפחתי אחרי ההחזר החדש', cashFlow.after))
      }
      return { results, repaymentRatio: result.pti, warning: target !== undefined && result.pti > target ? 'יחס ההחזר גבוה מהיעד שהזנת.'
        : result.pti > 40 && result.pti <= 50 ? 'יחס ההחזר מעל 40%. בנקים רבים מחמירים בתנאים או מבקשים הון עצמי נוסף ברמה הזו.' : undefined }
    },
  },
  'rate-stress': {
    fields: [amount('principal', 'סכום הלוואה או יתרה'), rate('baseRate', 'ריבית התחלתית שנתית'),
      rate('highRate', 'ריבית גבוהה לבדיקה'), term('months', 'תקופה בחודשים'), amount('income', 'הכנסה חודשית מוכרת'),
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
} satisfies FormGroup
