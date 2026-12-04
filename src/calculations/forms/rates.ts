import { anchorRate, annuity, convertAnnualRate, equalPrincipal, primeRate } from '../mortgage.ts'
import { loanAssumption, loanFields, moneyResult, percent, percentResult, rate, type FormGroup } from './shared.ts'

export const ratesForms = {
  prime: {
    marketSource: true,
    fields: [percent('bankRate', 'ריבית בנק ישראל'), { ...percent('margin', 'מרווח מסלול'), unit: 'נק׳ אחוז', signed: true }],
    assumption: 'ריבית פריים = ריבית בנק ישראל + 1.5 נקודות אחוז. ריבית המסלול = פריים + המרווח. בחישוב חדש נעשה שימוש בריבית האחרונה שנקראה מבנק ישראל.',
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
} satisfies FormGroup
