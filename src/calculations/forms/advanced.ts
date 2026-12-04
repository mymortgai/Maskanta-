import { bridgeLoan, capitalizationFee, compareOffers, earlyRepayment } from '../advanced.ts'
import { amount, fixedComparison, moneyResult, percentResult, rate, term, type FormGroup } from './shared.ts'

const effectiveCostNote = ' העלות השנתית האפקטיבית היא שיעור התשואה הפנימי של ההלוואה: הריבית שבה ערך התשלומים החודשיים שווה לסכום שהתקבל בפועל לאחר העמלות, בחישוב שנתי מורכב. היא מאפשרת להשוות הצעות בתקופות שונות.'
const differentTerms = 'התקופות שונות, ולכן סך התשלומים הנומינלי אינו משקף את ערך הכסף לאורך זמן. להשוואה השתמש בעלות השנתית האפקטיבית.'

export const advancedForms = {
  refinance: {
    fields: [amount('principal', 'יתרת קרן לסילוק'), rate('oldRate', 'ריבית שנתית קיימת'),
      term('oldMonths', 'חודשים שנותרו'), rate('newRate', 'ריבית שנתית חדשה'),
      term('newMonths', 'תקופה חדשה בחודשים'), amount('fee', 'עמלת פירעון מוקדם'), amount('otherFees', 'עלויות מחזור נוספות')],
    assumption: fixedComparison + effectiveCostNote + ' הזן עמלות ועלויות מהצעת הבנק. הזן 0 אם אין עלות.',
    calculate({ principal, oldRate, oldMonths, newRate, newMonths, fee, otherFees }) {
      const result = compareOffers(principal, { rate: oldRate, months: oldMonths, fees: 0 },
        { rate: newRate, months: newMonths, fees: fee + otherFees })
      return { results: [moneyResult('הפרש לטובת המחזור', result.difference),
        moneyResult('החזר חודשי קיים', result.paymentA), moneyResult('החזר חודשי חדש', result.paymentB),
        moneyResult('סך תשלומים שנותרו במסלול הקיים', result.totalA), moneyResult('סך תשלומים במחזור כולל עלויות', result.totalB),
        percentResult('עלות שנתית אפקטיבית · קיים', result.costA), percentResult('עלות שנתית אפקטיבית · מחזור כולל עלויות', result.costB)],
        warning: oldMonths !== newMonths ? differentTerms : undefined }
    },
  },
  'early-repayment': {
    fields: [amount('principal', 'יתרת קרן לסילוק'), rate('annualRate', 'ריבית שנתית נומינלית'),
      term('months', 'חודשים שנותרו'), amount('prepaid', 'סכום פירעון לקרן'),
      { ...amount('fee', 'עמלת פירעון מוקדם'), optional: true },
      { ...rate('averageRate', 'ריבית ממוצעת עדכנית לחישוב עמלת היוון'), optional: true }],
    assumption: 'פירעון בתחילת התקופה שנותרה בהלוואת שפיצר קבועה לא צמודה. במסלול הקיצור ממשיכים בהחזר המקורי עד התשלום האחרון. החיסכון הנומינלי כולל את עמלת הפירעון. הזן את העמלה מדוח הפירעון של הבנק, או הזן ריבית ממוצעת עדכנית לקבלת הערכה של עמלת ההיוון: ערך נוכחי של התשלומים שנותרו על הסכום הנפרע, מהוון בריבית הממוצעת, פחות הסכום הנפרע. ההערכה אינה כוללת עמלה תפעולית, הפרשי הצמדה, עמלת אי־הודעה מראש או הנחות לפי ותק ההלוואה.',
    calculate({ principal, annualRate, months, prepaid, fee, averageRate }) {
      if (fee === undefined && averageRate === undefined) {
        throw new RangeError('יש להזין עמלת פירעון מוקדם או ריבית ממוצעת עדכנית להערכת העמלה.')
      }
      const estimated = fee === undefined
      const charge = fee ?? capitalizationFee(prepaid, annualRate, months, averageRate!)
      const result = earlyRepayment(principal, annualRate, months, prepaid, charge)
      return { results: [moneyResult('יתרת קרן לאחר פירעון', result.balance),
        moneyResult('החזר לפני פירעון', result.currentPayment), moneyResult('החזר מופחת באותה תקופה', result.reducedPayment),
        { label: 'תקופה מקוצרת', value: result.shortenedMonths, unit: 'months' },
        moneyResult('חיסכון נטו בקיצור תקופה', result.shorterSaving),
        moneyResult('חיסכון נטו בהקטנת החזר', result.lowerPaymentSaving),
        ...(estimated ? [moneyResult('עמלת היוון משוערת', charge)] : [])],
        warning: estimated ? 'עמלת הפירעון היא הערכה בלבד. העמלה המחייבת מופיעה בדוח הפירעון של הבנק.' : undefined }
    },
  },
  bridge: {
    fields: [amount('purchase', 'מחיר הדירה החליפית'), amount('costs', 'הוצאות רכישה'),
      amount('equity', 'הון עצמי זמין לפני המכירה'), amount('mortgage', 'משכנתא קבועה לרכישה'),
      amount('proceeds', 'תמורה צפויה ממכירת הדירה'), amount('saleBalance', 'יתרת חוב על הדירה הנמכרת'),
      amount('saleCosts', 'הוצאות מכירה'), rate('annualRate', 'ריבית גישור שנתית'),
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
    assumption: fixedComparison + effectiveCostNote + ' ההפרש הוא סך הצעה א׳ פחות סך הצעה ב׳.',
    calculate({ principal, rateA, monthsA, feesA, rateB, monthsB, feesB }) {
      const result = compareOffers(principal, { rate: rateA, months: monthsA, fees: feesA },
        { rate: rateB, months: monthsB, fees: feesB })
      return { results: [moneyResult('הפרש כולל · א׳ פחות ב׳', result.difference),
        moneyResult('החזר חודשי · א׳', result.paymentA), moneyResult('החזר חודשי · ב׳', result.paymentB),
        moneyResult('סך תשלומים כולל עלויות · א׳', result.totalA), moneyResult('סך תשלומים כולל עלויות · ב׳', result.totalB),
        percentResult('עלות שנתית אפקטיבית · א׳', result.costA), percentResult('עלות שנתית אפקטיבית · ב׳', result.costB)],
        warning: monthsA !== monthsB ? differentTerms : undefined }
    },
  },
} satisfies FormGroup
