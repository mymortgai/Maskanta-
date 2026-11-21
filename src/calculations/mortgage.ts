export function financing(price: number, recognizedValue: number, loan: number, expenses: number) {
  if (recognizedValue <= 0) throw new RangeError('השווי המוכר לבנק חייב להיות גדול מאפס.')
  return {
    ltv: loan / recognizedValue * 100,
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
