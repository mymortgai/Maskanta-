export function financing(price: number, recognizedValue: number, loan: number, expenses: number) {
  if (recognizedValue <= 0) throw new RangeError('השווי המוכר לבנק חייב להיות גדול מאפס.')
  // Directive 329 measures financing against the lower of the purchase price and the appraisal.
  const base = price > 0 ? Math.min(price, recognizedValue) : recognizedValue
  return {
    base,
    ltv: loan / base * 100,
    purchaseEquity: price - loan,
    totalEquity: price + expenses - loan,
  }
}

export function repaymentCapacity(income: number, commitments: number, payment: number) {
  const disposable = income - commitments
  if (disposable <= 0) throw new RangeError('ההכנסה הפנויה המוכרת חייבת להיות גדולה מאפס.')
  return { disposable, pti: payment / disposable * 100 }
}

export function primeRate(bankRate: number, margin: number) {
  const prime = bankRate + 1.5
  return { prime, trackRate: prime + margin }
}

export function annuityFactor(monthlyRate: number, months: number) {
  return monthlyRate === 0 ? months : -Math.expm1(-months * Math.log1p(monthlyRate)) / monthlyRate
}

function monthlyRate(annualRate: number, months: number) {
  if (!Number.isInteger(months) || months < 1 || months > 360) {
    throw new RangeError('יש להזין תקופה של 1 עד 360 חודשים שלמים.')
  }
  return annualRate / 1200
}

export function annuity(principal: number, annualRate: number, months: number) {
  const rate = monthlyRate(annualRate, months)
  const payment = rate === 0 ? principal / months :
    principal * (rate / -Math.expm1(-months * Math.log1p(rate)))
  const total = payment * months
  return { payment, total, interest: total - principal }
}

export function equalPrincipal(principal: number, annualRate: number, months: number) {
  const rate = monthlyRate(annualRate, months)
  const monthlyPrincipal = principal / months
  const interest = (principal + monthlyPrincipal) * (months / 2) * rate
  return {
    monthlyPrincipal,
    firstPayment: monthlyPrincipal + principal * rate,
    lastPayment: monthlyPrincipal * (1 + rate),
    total: principal + interest,
    interest,
  }
}

export function convertAnnualRate(rate: number, periods: number, from: 'nominal' | 'effective') {
  const periodic = from === 'nominal' ? rate / 100 / periods
    : Math.expm1(Math.log1p(rate / 100) / periods)
  return {
    periodic: periodic * 100,
    nominal: periodic * periods * 100,
    effective: Math.expm1(periods * Math.log1p(periodic)) * 100,
  }
}

export function anchorRate(anchor: number, margin: number) {
  return anchor + margin
}

export function rateStress(principal: number, baseRate: number, highRate: number, months: number,
  income: number, commitments: number) {
  if (highRate < baseRate) throw new RangeError('ריבית התרחיש צריכה להיות לפחות כמו ריבית הבסיס.')
  const base = annuity(principal, baseRate, months).payment
  const stressed = annuity(principal, highRate, months).payment
  return {
    base, stressed, increase: stressed - base,
    basePti: repaymentCapacity(income, commitments, base).pti,
    stressedPti: repaymentCapacity(income, commitments, stressed).pti,
  }
}

export function familyCashFlow(income: number, expenses: number, mortgagePayment: number) {
  const before = income - expenses
  return { before, after: before - mortgagePayment }
}
