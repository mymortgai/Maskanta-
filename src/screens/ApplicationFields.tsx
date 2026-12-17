import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { localDate, maxLoans, yearsSince, type Borrower, type Client, type ExistingLoan } from '../storage/crm'
import { applicationSummary, assessmentMonthly, loansTotal, monthsLeft } from '../calculations/clientInput'
import { formatMoney, groupDigits } from '../calculations/display'

export const caseAmountInput = (value: string) => value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12)

type BorrowerFieldsProps = {
  borrower: Borrower
  onChange: (change: Partial<Borrower>) => void
  /** Shows the fields without the folding wrapper, as in the single-category editor. */
  bare?: boolean
}

function Fold({ bare, title, count, onClose, children }: {
  bare?: boolean; title: string; count?: number; onClose?: () => void; children: ReactNode
}) {
  if (bare) return <>{children}</>
  return <details className="overview-disclosure application-extra" onToggle={onClose && (event => {
    if (!event.currentTarget.open) onClose()
  })}>
    <summary><strong>{title}</strong>{count ? <small> ({count})</small> : null}<ChevronDown size={16} aria-hidden="true" /></summary>
    {children}
  </details>
}

export function BorrowerApplicationFields({ borrower, canEditIdentity, onChange }: {
  borrower: Borrower
  canEditIdentity: boolean
  onChange: (change: Partial<Borrower>) => void
}) {
  return <>
    <BorrowerPersonalFields borrower={borrower} canEditIdentity={canEditIdentity} onChange={onChange} />
    <BorrowerIncomeFields borrower={borrower} onChange={onChange} />
    <BorrowerLoanFields borrower={borrower} onChange={onChange} />
  </>
}

export function BorrowerPersonalFields({ borrower, canEditIdentity, onChange, bare, person = 'הלווה' }: BorrowerFieldsProps & { canEditIdentity: boolean; person?: string }) {
  const [identityVisible, setIdentityVisible] = useState(false)
  const age = yearsSince(borrower.birthDate)
  const contact = [['phone', `טלפון ${person}`, 30], ['email', 'דוא״ל', 120], ['address', 'כתובת מגורים', 160],
    ['employer', 'מקום עבודה', 100], ['jobTitle', 'תפקיד', 100]] as const
  return <Fold bare={bare} title="פרטים אישיים ותעסוקה" onClose={() => setIdentityVisible(false)}>
      <div className="mix-fields">
        {contact.map(([key, label, maxLength]) => <label className="calc-field" key={key}>{label}
          <input value={borrower[key] ?? ''} maxLength={maxLength}
            onChange={event => onChange({ [key]: event.target.value })} />
        </label>)}
        <label className="calc-field">תאריך תחילת עבודה
          <input type="date" value={borrower.employmentStart ?? ''}
            onChange={event => onChange({ employmentStart: event.target.value || undefined })} />
        </label>
        <label className="calc-field">תאריך לידה
          <input type="date" max={localDate()} value={borrower.birthDate ?? ''}
            onChange={event => onChange({ birthDate: event.target.value || undefined })} />
        </label>
      </div>
      {age !== undefined && <p className="financing-hint">גיל: <bdi>{age}</bdi></p>}
      <div className="calc-form application-identity">
        {canEditIdentity ? <>
          {identityVisible ? <label className="calc-field">מספר תעודת זהות
            <input value={borrower.identityNumber ?? ''} inputMode="numeric" autoComplete="off" dir="ltr" maxLength={9}
              onChange={event => onChange({ identityNumber: event.target.value.replace(/\D/g, '').slice(0, 9) || undefined })} />
          </label> : <p>מספר תעודת זהות {borrower.identityNumber
            ? <bdi>•••••{borrower.identityNumber.slice(-4)}</bdi> : 'טרם הוזן'}</p>}
          <button type="button" className="pill secondary-action" onClick={() => setIdentityVisible(!identityVisible)}>
            {identityVisible ? 'הסתרת מספר זהות' : 'הצגה או עריכה של מספר זהות'}
          </button>
        </> : <p className="financing-hint">להזנת מספר זהות יש לפתוח את הכספת עם קוד בן 12 תווים לפחות.</p>}
      </div>
  </Fold>
}

export function BorrowerIncomeFields({ borrower, onChange, bare }: BorrowerFieldsProps) {
  const payslips = borrower.payslips ?? ['', '', '']
  const additional = borrower.additionalIncome ?? []
  const assessments = borrower.assessments ?? ['', '']
  return <Fold bare={bare} title="תלושי שכר והכנסות נוספות">
      <div className="calc-form">
        {borrower.employment === 'self' && <>
          <h3>שומות מס (עצמאי)</h3>
          <label className="mix-check">
            <input type="checkbox" checked={borrower.useAssessmentAverage ?? false}
              onChange={event => onChange({ useAssessmentAverage: event.target.checked,
                ...event.target.checked && { usePayslipAverage: false } })} />
            שימוש בממוצע השומות כהכנסה עיקרית
          </label>
          <div className="mix-fields">
            {assessments.map((value, index) => <label className="calc-field" key={index}>
              {index === 0 ? 'הכנסה שנתית נטו, שומה אחרונה (₪)' : 'הכנסה שנתית נטו, שומה קודמת (₪)'}
              <input inputMode="numeric" value={groupDigits(value)} onChange={event => onChange({
                assessments: assessments.map((entry, position) => position === index ? caseAmountInput(event.target.value) : entry),
              })} />
            </label>)}
          </div>
          {assessmentMonthly(borrower) !== undefined && <p className="financing-hint">
            ממוצע חודשי לפי השומות: <bdi>{formatMoney(Math.round(assessmentMonthly(borrower) ?? 0), 0)}</bdi>
          </p>}
          <h3>תלושי שכר</h3>
        </>}
        <label className="mix-check">
          <input type="checkbox" checked={borrower.usePayslipAverage ?? false}
            onChange={event => onChange({ usePayslipAverage: event.target.checked,
              ...event.target.checked && { useAssessmentAverage: false } })} />
          שימוש בממוצע של שלושה תלושים כהכנסה עיקרית
        </label>
        <div className="mix-fields">
          {payslips.map((value, index) => <label className="calc-field" key={index}>תלוש {index + 1} נטו (₪)
            <input inputMode="numeric" value={groupDigits(value)} onChange={event => onChange({
              payslips: payslips.map((entry, position) => position === index ? caseAmountInput(event.target.value) : entry),
            })} />
          </label>)}
        </div>
        <h3>הכנסות חודשיות נוספות</h3>
        {additional.map((item, index) => <div className="calc-form application-income" key={index}>
          <div className="mix-fields">
            <label className="calc-field">מקור הכנסה {index + 1}
              <input maxLength={100} value={item.source} onChange={event => onChange({
                additionalIncome: additional.map((entry, position) => position === index ? { ...entry, source: event.target.value } : entry),
              })} />
            </label>
            <label className="calc-field">סכום נטו לחודש (₪)
              <input inputMode="numeric" value={groupDigits(item.amount)} onChange={event => onChange({
                additionalIncome: additional.map((entry, position) => position === index ? { ...entry, amount: caseAmountInput(event.target.value) } : entry),
              })} />
            </label>
          </div>
          <button type="button" className="pill secondary-action"
            onClick={() => onChange({ additionalIncome: additional.filter((_, position) => position !== index) })}>הסרת הכנסה</button>
        </div>)}
        {additional.length < 10 && <button type="button" className="pill secondary-action"
          onClick={() => onChange({ additionalIncome: [...additional, { source: '', amount: '' }] })}>הוספת הכנסה</button>}
      </div>
  </Fold>
}

export function BorrowerLoanFields({ borrower, onChange, bare }: BorrowerFieldsProps) {
  const loans = borrower.loans ?? []
  const setLoans = (next: ExistingLoan[]) => onChange({ loans: next, commitments: loansTotal(next) })
  const today = localDate()
  return <Fold bare={bare} title="הלוואות קיימות" count={loans.length}>
      <div className="calc-form">
        <p className="financing-hint">כשמפרטים הלוואות, סך ההתחייבויות לחודש מחושב מהן.</p>
        {loans.map((loan, index) => {
          const left = monthsLeft(loan.ends, today)
          const change = (patch: Partial<ExistingLoan>) => setLoans(loans.map((entry, position) => position === index ? { ...entry, ...patch } : entry))
          return <div className="calc-form application-income" key={index}>
            <div className="mix-fields">
              <label className="calc-field">סוג ההלוואה {index + 1}
                <input maxLength={60} value={loan.kind} placeholder="למשל: הלוואת רכב" onChange={event => change({ kind: event.target.value })} />
              </label>
              <label className="calc-field">החזר חודשי (₪)
                <input inputMode="numeric" value={groupDigits(loan.monthly)} onChange={event => change({ monthly: caseAmountInput(event.target.value) })} />
              </label>
              <label className="calc-field">מועד סיום
                <input type="date" value={loan.ends ?? ''} onChange={event => change({ ends: event.target.value || undefined })} />
              </label>
            </div>
            {left !== undefined && <p className="financing-hint">{left < 0 ? 'ההלוואה הסתיימה' : `מסתיימת בעוד ${left} חודשים`}</p>}
            <button type="button" className="pill secondary-action"
              onClick={() => setLoans(loans.filter((_, position) => position !== index))}>הסרת הלוואה</button>
          </div>
        })}
        {loans.length < maxLoans && <button type="button" className="pill secondary-action"
          onClick={() => setLoans([...loans, { kind: '', monthly: '' }])}>הוספת הלוואה</button>}
      </div>
  </Fold>
}

export function ApplicationTotals({ client }: { client: Client }) {
  const summary = applicationSummary(client)
  const cash = (value?: number) => value === undefined ? '—' : formatMoney(value)
  return (
    <section className="panel case-overview-facts">
      <h2>סיכום הבקשה</h2>
      <dl className="case-facts application-totals">
        <div><dt>סך הכנסות נטו</dt><dd><bdi>{cash(summary.income)}</bdi></dd></div>
        <div><dt>סך התחייבויות</dt><dd><bdi>{cash(summary.commitments)}</bdi></dd></div>
        <div><dt>הכנסה פנויה</dt><dd><bdi>{cash(summary.available)}</bdi></dd></div>
        <div><dt>{client.recognizedValue ? 'שיעור מימון לפי שווי מוכר' : 'שיעור מימון לפי מחיר חוזה'}</dt>
          <dd><bdi>{summary.financingRatio === undefined ? '—' : `${summary.financingRatio.toFixed(2)}%`}</bdi></dd>
        </div>
      </dl>
      {(summary.income === undefined || summary.commitments === undefined) && <p className="financing-hint">
        הסיכום מתעדכן כשמולאו הכנסות והתחייבויות לכל הלווים. אם אין התחייבויות, הזן 0.
      </p>}
    </section>
  )
}
