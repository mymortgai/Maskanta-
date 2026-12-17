import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { groupDigits } from '../calculations/display'
import { banks as defaultBanks, maxPayments, purchaseTypeLabels, type Contact, type SellerPayment, type Submission } from '../storage/crm'
import { caseAmountInput } from './ApplicationFields'

const code = (value: string) => value.replace(/[^\d/-]/g, '').slice(0, 12)
const contacts = [['lawyer', 'עורך דין'], ['appraiser', 'שמאי'], ['seller', 'מוכר / קבלן']] as const

// What the banks need for the submission. The account's bank is kept by name only, never an account number.
export function SubmissionFields({ value, banks = defaultBanks, onChange }: {
  value?: Submission
  banks?: readonly string[]
  onChange: (next: Submission) => void
}) {
  const submission = value ?? {}
  const set = (change: Partial<Submission>) => onChange({ ...submission, ...change })
  const [startOpen] = useState(() => Object.values(submission).some(item => item !== undefined))
  const payments = submission.payments ?? []
  const setPayments = (next: SellerPayment[]) => set({ payments: next.length ? next : undefined })
  const scheduled = payments.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
  const targets = submission.targetBanks ?? []
  const otherHome = submission.homeBank !== undefined && !banks.includes(submission.homeBank)
  const setContact = (key: (typeof contacts)[number][0], change: Partial<Contact>) => {
    const next = { name: '', phone: '', ...submission[key], ...change }
    set({ [key]: next.name || next.phone ? next : undefined })
  }

  return (
    <details className="panel overview-disclosure" open={startOpen || undefined}>
      <summary><strong>להגשה לבנקים</strong><ChevronDown size={16} aria-hidden="true" /></summary>
      <div className="calc-form">
        <h3>פרטי הנכס</h3>
        <div className="mix-fields">
          {([['block', 'גוש'], ['parcel', 'חלקה'], ['subParcel', 'תת־חלקה']] as const).map(([key, label]) =>
            <label className="calc-field" key={key}>{label}
              <input inputMode="numeric" dir="ltr" value={submission[key] ?? ''}
                onChange={event => set({ [key]: code(event.target.value) || undefined })} />
            </label>)}
          <label className="calc-field">חדרים
            <select value={submission.rooms ?? ''} onChange={event => set({ rooms: event.target.value || undefined })}>
              <option value="">בחירה</option>
              {Array.from({ length: 15 }, (_, index) => String(1 + index / 2)).map(rooms => <option key={rooms} value={rooms}>{rooms}</option>)}
            </select>
          </label>
          <label className="calc-field">שטח (מ״ר)
            <input inputMode="numeric" maxLength={4} value={submission.area ?? ''}
              onChange={event => set({ area: event.target.value.replace(/\D/g, '').slice(0, 4) || undefined })} />
          </label>
          <label className="calc-field">סוג הרכישה
            <select value={submission.purchaseType ?? ''} onChange={event => set({
              purchaseType: (event.target.value || undefined) as Submission['purchaseType'],
            })}>
              <option value="">בחירה</option>
              {Object.entries(purchaseTypeLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div>

        <h3>החוזה ולוח התשלומים למוכר</h3>
        <label className="calc-field">תאריך חתימת החוזה
          <input type="date" value={submission.contractDate ?? ''} onChange={event => set({ contractDate: event.target.value || undefined })} />
        </label>
        {payments.map((payment, index) => {
          const change = (patch: Partial<SellerPayment>) => setPayments(payments.map((item, position) => position === index ? { ...item, ...patch } : item))
          return <div className="calc-form application-income" key={index}>
            <div className="mix-fields">
              <label className="calc-field">תשלום {index + 1}: תאריך
                <input type="date" value={payment.date ?? ''} onChange={event => change({ date: event.target.value || undefined })} />
              </label>
              <label className="calc-field">סכום (₪)
                <input inputMode="numeric" value={groupDigits(payment.amount)} onChange={event => change({ amount: caseAmountInput(event.target.value) })} />
              </label>
            </div>
            <button type="button" className="pill secondary-action"
              onClick={() => setPayments(payments.filter((_, position) => position !== index))}>הסרת תשלום</button>
          </div>
        })}
        {payments.length < maxPayments && <button type="button" className="pill secondary-action"
          onClick={() => setPayments([...payments, { amount: '' }])}>הוספת תשלום</button>}
        {payments.length > 0 && <p className="financing-hint">סך התשלומים: <bdi>{groupDigits(String(scheduled))} ₪</bdi></p>}

        <h3>אנשי קשר</h3>
        {contacts.map(([key, label]) => <div className="mix-fields" key={key}>
          <label className="calc-field">{label}: שם
            <input maxLength={80} value={submission[key]?.name ?? ''} onChange={event => setContact(key, { name: event.target.value })} />
          </label>
          <label className="calc-field">{label}: טלפון
            <input type="tel" maxLength={30} value={submission[key]?.phone ?? ''} onChange={event => setContact(key, { phone: event.target.value })} />
          </label>
        </div>)}

        <h3>בנקים</h3>
        <label className="calc-field">הבנק שבו מתנהל החשבון
          <select value={otherHome ? 'other' : submission.homeBank ?? ''} onChange={event => set({
            homeBank: event.target.value === 'other' ? '' : event.target.value || undefined,
          })}>
            <option value="">בחירה</option>
            {banks.map(bank => <option key={bank} value={bank}>{bank}</option>)}
            <option value="other">בנק אחר</option>
          </select>
        </label>
        {otherHome && <label className="calc-field">שם הבנק
          <input maxLength={60} value={submission.homeBank ?? ''} onChange={event => set({ homeBank: event.target.value })} />
        </label>}
        <p className="financing-hint">שם הבנק בלבד. מספר חשבון לא נשמר במערכת.</p>
        <fieldset className="bank-picks">
          <legend>בנקים להגשה</legend>
          {banks.map(bank => <label key={bank} className="mix-check">
            <input type="checkbox" checked={targets.includes(bank)} onChange={event => {
              const next = event.target.checked ? [...targets, bank] : targets.filter(item => item !== bank)
              set({ targetBanks: next.length ? next : undefined })
            }} />
            {bank}
          </label>)}
        </fieldset>
      </div>
    </details>
  )
}
