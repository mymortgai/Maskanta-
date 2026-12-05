import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { Borrower, Client } from '../storage/crm'
import { applicationSummary } from '../calculations/clientInput'
import { formatMoney, groupDigits } from '../calculations/display'

export const caseAmountInput = (value: string) => value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12)

export function BorrowerApplicationFields({ borrower, canEditIdentity, onChange }: {
  borrower: Borrower
  canEditIdentity: boolean
  onChange: (change: Partial<Borrower>) => void
}) {
  const [identityVisible, setIdentityVisible] = useState(false)
  const payslips = borrower.payslips ?? ['', '', '']
  const additional = borrower.additionalIncome ?? []
  const contact = [['phone', 'טלפון הלווה', 30], ['email', 'דוא״ל', 120], ['address', 'כתובת מגורים', 160],
    ['employer', 'מקום עבודה', 100], ['jobTitle', 'תפקיד', 100]] as const
  return <>
    <details className="overview-disclosure application-extra" onToggle={event => {
      if (!event.currentTarget.open) setIdentityVisible(false)
    }}>
      <summary><strong>פרטים אישיים ותעסוקה</strong><ChevronDown size={16} aria-hidden="true" /></summary>
      <div className="mix-fields">
        {contact.map(([key, label, maxLength]) => <label className="calc-field" key={key}>{label}
          <input value={borrower[key] ?? ''} maxLength={maxLength}
            onChange={event => onChange({ [key]: event.target.value })} />
        </label>)}
        <label className="calc-field">תאריך תחילת עבודה
          <input type="date" value={borrower.employmentStart ?? ''}
            onChange={event => onChange({ employmentStart: event.target.value || undefined })} />
        </label>
      </div>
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
    </details>
    <details className="overview-disclosure application-extra">
      <summary><strong>תלושי שכר והכנסות נוספות</strong><ChevronDown size={16} aria-hidden="true" /></summary>
      <div className="calc-form">
        <label className="mix-check">
          <input type="checkbox" checked={borrower.usePayslipAverage ?? false}
            onChange={event => onChange({ usePayslipAverage: event.target.checked })} />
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
    </details>
  </>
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
