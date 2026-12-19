import { useState } from 'react'
import { ChevronDown, House, Plus } from 'lucide-react'
import {
  employmentLabels, localDate, purchaseTypeLabels, maritalStatusLabels, maxBorrowers, newId, serviceTypeLabels, yearsSince,
  creditHistoryLabels, type Application, type Borrower, type Client, type Employment,
} from '../storage/crm'
import { ApplicationTotals, BorrowerApplicationFields, caseAmountInput } from './ApplicationFields'
import { primaryIncomeSource } from '../calculations/clientInput'
import { MixPreferencesFields } from './MixPreferencesFields'
import { SubmissionFields } from './SubmissionFields'
import { dealTypes, type DealType } from '../storage/preferences'

export const emptyBorrower: Borrower = { name: '', income: '', employment: 'salaried', commitments: '' }
const amount = caseAmountInput
export const grouped = (value: string) => value && Number(value).toLocaleString('en-US')

export function applicationIdentityProblem(client: Client) {
  const wrong = (person: { identityNumber?: string }) => person.identityNumber && !/^\d{9}$/.test(person.identityNumber)
  const index = client.borrowers.findIndex(wrong)
  if (index !== -1) return `מספר תעודת הזהות של לווה ${index + 1} צריך לכלול 9 ספרות.`
  const guarantor = (client.guarantors ?? []).findIndex(wrong)
  return guarantor === -1 ? '' : `מספר תעודת הזהות של ערב ${guarantor + 1} צריך לכלול 9 ספרות.`
}

type FormProps = { form: Client; onChange: (change: Partial<Client>) => void }
const applicationSetter = ({ form, onChange }: FormProps) =>
  (change: Partial<Application>) => onChange({ application: { ...form.application, ...change } })
export const borrowerSetter = ({ form, onChange }: FormProps) => (index: number, change: Partial<Borrower>) =>
  onChange({ borrowers: form.borrowers.map((item, position) => position === index ? { ...item, ...change } : item) })

export function DealAmountFields({ form, onChange: set }: FormProps) {
  return <div className="case-detail-fields">
    <label className="calc-field">מחיר הרכישה (₪)<input inputMode="numeric" value={grouped(form.price)} onChange={event => set({ price: amount(event.target.value) })} /></label>
    <label className="calc-field">סכום הלוואה (₪)<input inputMode="numeric" value={grouped(form.loan)} onChange={event => set({ loan: amount(event.target.value) })} /></label>
    <label className="calc-field case-bank-value">
      <span>שווי מוכר לבנק (₪) <small>רשות</small></span>
      <input inputMode="numeric" value={grouped(form.recognizedValue ?? '')}
        onChange={event => set({ recognizedValue: amount(event.target.value).replace(/^0$/, '') })} />
    </label>
  </div>
}

export function PropertyFields(props: FormProps) {
  const application = props.form.application ?? {}
  const setApplication = applicationSetter(props)
  return <>
    <label className="calc-field">סוג הנכס
      <select value={application.propertyType ?? ''} onChange={event => setApplication({
        propertyType: (event.target.value || undefined) as DealType | undefined,
      })}>
        <option value="">בחירה</option>
        {(Object.keys(dealTypes) as DealType[]).map(key => <option key={key} value={key}>{dealTypes[key]}</option>)}
      </select>
    </label>
    <label className="calc-field">הון עצמי זמין (₪)
      <input value={grouped(application.equity ?? '')} inputMode="numeric"
        onChange={event => setApplication({ equity: amount(event.target.value) })} />
    </label>
  </>
}

export function CreditFields(props: FormProps) {
  const application = props.form.application ?? {}
  const setApplication = applicationSetter(props)
  return <>
    <label className="calc-field">היסטוריית אשראי
      <select value={application.creditHistory ?? ''} onChange={event => setApplication({
        creditHistory: (event.target.value || undefined) as Application['creditHistory'],
      })}>
        <option value="">בחירה</option>
        {Object.entries(creditHistoryLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    {application.creditHistory === 'issues' && <label className="calc-field">פירוט בעיות האשראי
      <textarea rows={2} maxLength={500} value={application.creditNotes ?? ''}
        onChange={event => setApplication({ creditNotes: event.target.value })} />
    </label>}
  </>
}

const purposes = ['רכישה', 'מחזור משכנתא', 'הלוואה לכל מטרה', 'בנייה עצמית'] as const
const purchaseKinds = purchaseTypeLabels

/** The kind of purchase: the one chosen (kept with the submission details), else text written before that names one. */
export function purchaseKindOf(application: Application) {
  return application.submission?.purchaseType ?? (Object.keys(purchaseKinds) as (keyof typeof purchaseKinds)[])
    .find(key => purchaseKinds[key] === application.dealType?.trim())
}

/** The loan's purpose and the kind of purchase as choices; text written before the choices stays as "other". */
export function PurposeFields(props: FormProps) {
  const application = props.form.application ?? {}
  const setApplication = applicationSetter(props)
  const purpose = application.purpose?.trim() ?? ''
  const listed = (purposes as readonly string[]).includes(purpose)
  const [other, setOther] = useState(Boolean(purpose) && !listed)
  const kind = purchaseKindOf(application)
  const oldKind = !kind && application.dealType?.trim()
  return <div className="mix-fields">
    <label className="calc-field">מטרת ההלוואה
      <select value={other ? 'other' : purpose} onChange={event => {
        const value = event.target.value
        setOther(value === 'other')
        setApplication({ purpose: value === 'other' ? (listed ? '' : purpose) : value })
      }}>
        <option value="">בחירה</option>
        {purposes.map(item => <option key={item} value={item}>{item}</option>)}
        <option value="other">אחר</option>
      </select>
    </label>
    {other && <label className="calc-field">פירוט המטרה
      <input value={application.purpose ?? ''} maxLength={100} onChange={event => setApplication({ purpose: event.target.value })} />
    </label>}
    <label className="calc-field">סוג עסקה
      <select value={kind ?? (oldKind ? 'old' : '')} onChange={event => {
        const value = event.target.value as keyof typeof purchaseKinds | ''
        if (value === 'old' as string) return
        setApplication({ dealType: value ? purchaseKinds[value] : '',
          submission: { ...application.submission, purchaseType: value || undefined } })
      }}>
        <option value="">בחירה</option>
        {(Object.keys(purchaseKinds) as (keyof typeof purchaseKinds)[]).map(key => <option key={key} value={key}>{purchaseKinds[key]}</option>)}
        {oldKind && <option value="old">{oldKind} (נכתב קודם)</option>}
      </select>
    </label>
    <label className="calc-field">מיקום הנכס
      <input value={application.propertyLocation ?? ''} maxLength={160} onChange={event => setApplication({ propertyLocation: event.target.value })} />
    </label>
  </div>
}

export function BorrowerNameFields({ borrower, onChange }: { borrower: Borrower; onChange: (change: Partial<Borrower>) => void }) {
  return <>
    <label className="calc-field">שם<input value={borrower.name} maxLength={80} onChange={event => onChange({ name: event.target.value })} /></label>
    <label className="calc-field">תעסוקה
      <select value={borrower.employment} onChange={event => onChange({ employment: event.target.value as Employment })}>
        {(Object.keys(employmentLabels) as Employment[]).map(item => <option key={item} value={item}>{employmentLabels[item]}</option>)}
      </select>
    </label>
  </>
}

export function IncomeInput({ borrower, onChange }: { borrower: Borrower; onChange: (change: Partial<Borrower>) => void }) {
  return <label className="calc-field">הכנסה נטו לחודש (₪)<input inputMode="numeric" disabled={primaryIncomeSource(borrower) !== 'manual'}
    value={grouped(borrower.income)} onChange={event => onChange({ income: amount(event.target.value) })} /></label>
}

export function CommitmentsInput({ borrower, onChange }: { borrower: Borrower; onChange: (change: Partial<Borrower>) => void }) {
  return <label className="calc-field">התחייבויות לחודש (₪)<input inputMode="numeric" disabled={Boolean(borrower.loans?.length)}
    value={grouped(borrower.commitments)} onChange={event => onChange({ commitments: amount(event.target.value) })} /></label>
}

export function EligibilityFields(props: FormProps & { keys?: string[] }) {
  const { form } = props
  const application = form.application ?? {}
  const setApplication = applicationSetter(props)
  const setBorrower = borrowerSetter(props)
  return <div className="calc-form">
    <div className="mix-fields">
      <label className="calc-field">מצב משפחתי
        <select value={application.maritalStatus ?? ''} onChange={event => setApplication({
          maritalStatus: (event.target.value || undefined) as Application['maritalStatus'],
        })}>
          <option value="">בחירה לפי הצורך</option>
          {Object.entries(maritalStatusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="calc-field">תאריך נישואין
        <input type="date" max={localDate()} value={application.marriageDate ?? ''}
          onChange={event => setApplication({ marriageDate: event.target.value || undefined })} />
      </label>
      <label className="calc-field">מספר ילדים מתחת לגיל 21
        <input inputMode="numeric" value={application.childrenUnder21 ?? ''} maxLength={2}
          onChange={event => setApplication({ childrenUnder21: amount(event.target.value).slice(0, 2) })} />
      </label>
    </div>
    {yearsSince(application.marriageDate) !== undefined && <p className="financing-hint">
      שנות נישואין מלאות לפי התאריך שהוזן: <bdi>{yearsSince(application.marriageDate)}</bdi>
    </p>}
    {form.borrowers.map((borrower, index) => <fieldset className="calc-field-group" key={props.keys?.[index] ?? index}>
      <legend>{borrower.name || `לווה ${index + 1}`}</legend>
      <div className="mix-fields">
        <label className="calc-field">מספר אחים ואחיות
          <input inputMode="numeric" maxLength={2} value={borrower.siblings ?? ''}
            onChange={event => setBorrower(index, { siblings: amount(event.target.value).slice(0, 2) || undefined })} />
        </label>
        <label className="calc-field">סוג שירות
          <select value={borrower.serviceType ?? ''} onChange={event => {
            const serviceType = (event.target.value || undefined) as Borrower['serviceType']
            setBorrower(index, { serviceType, serviceMonths: serviceType === 'none' ? undefined : borrower.serviceMonths })
          }}>
            <option value="">בחירה לפי הצורך</option>
            {Object.entries(serviceTypeLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {borrower.serviceType !== 'none' && <label className="calc-field">חודשי שירות
          <input inputMode="numeric" maxLength={3} value={borrower.serviceMonths ?? ''}
            onChange={event => setBorrower(index, { serviceMonths: amount(event.target.value).slice(0, 3) || undefined })} />
        </label>}
      </div>
    </fieldset>)}
    <label className="calc-field">הערות זכאות
      <textarea rows={2} maxLength={500} value={application.eligibilityNotes ?? ''}
        onChange={event => setApplication({ eligibilityNotes: event.target.value })} />
    </label>
  </div>
}

export function ApplicationEditor({ form, canEditIdentity, banks, onChange: set }: {
  form: Client
  canEditIdentity: boolean
  banks?: readonly string[]
  onChange: (change: Partial<Client>) => void
}) {
  const [borrowerKeys, setBorrowerKeys] = useState(() => form.borrowers.map(() => newId()))
  const props = { form, onChange: set }
  const setBorrower = borrowerSetter(props)
  const setApplication = applicationSetter(props)
  const application = form.application ?? {}

  return (
    <div className="application-editor">
      <section className="panel calc-form">
        <div className="case-detail-group case-deal-fields" role="group" aria-labelledby="case-deal-fields">
          <h3 id="case-deal-fields"><House size={17} aria-hidden="true" />סכומי העסקה</h3>
          <DealAmountFields {...props} />
        </div>
      </section>
      <section className="panel calc-form" aria-labelledby="case-feasibility-fields">
        <h3 id="case-feasibility-fields">לבדיקת היתכנות</h3>
        <div className="mix-fields">
          <PropertyFields {...props} />
        </div>
        <CreditFields {...props} />
        <p className="financing-hint">תאריך לידה, הלוואות קיימות ושומות מס נמצאים בפרטי כל לווה.</p>
      </section>
      <MixPreferencesFields value={application.mixPreferences} onChange={mixPreferences => setApplication({ mixPreferences })} />
      <SubmissionFields value={application.submission} banks={banks} onChange={submission => setApplication({ submission })} />
      <details className="panel overview-disclosure">
        <summary><strong>מטרת ההלוואה ופרטי הנכס</strong><ChevronDown size={16} aria-hidden="true" /></summary>
        <PurposeFields {...props} />
      </details>
      {form.borrowers.map((borrower, index) => (
        <fieldset className="panel calc-form borrower" key={borrowerKeys[index]}>
          <legend>לווה {index + 1}</legend>
          <div className="mix-fields">
            <BorrowerNameFields borrower={borrower} onChange={change => setBorrower(index, change)} />
            <IncomeInput borrower={borrower} onChange={change => setBorrower(index, change)} />
            <CommitmentsInput borrower={borrower} onChange={change => setBorrower(index, change)} />
          </div>
          <BorrowerApplicationFields borrower={borrower} canEditIdentity={canEditIdentity}
            onChange={change => setBorrower(index, change)} />
          {form.borrowers.length > 1 && <button type="button" className="pill secondary-action mix-remove"
            onClick={() => {
              setBorrowerKeys(keys => keys.filter((_, position) => position !== index))
              set({ borrowers: form.borrowers.filter((_, position) => position !== index) })
            }}>הסרת לווה</button>}
        </fieldset>
      ))}
      {form.borrowers.length < maxBorrowers && <button type="button" className="pill secondary-action mix-add-track"
        onClick={() => {
          setBorrowerKeys(keys => [...keys, newId()])
          set({ borrowers: [...form.borrowers, emptyBorrower] })
        }}><Plus size={17} aria-hidden="true" /> הוספת לווה</button>}
      <details className="panel overview-disclosure">
        <summary><strong>נתוני זכאות (רשות)</strong><ChevronDown size={16} aria-hidden="true" /></summary>
        <EligibilityFields {...props} keys={borrowerKeys} />
      </details>
      <ApplicationTotals client={form} />
    </div>
  )
}
