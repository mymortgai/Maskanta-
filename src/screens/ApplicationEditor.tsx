import { useState } from 'react'
import { ChevronDown, House, Plus } from 'lucide-react'
import {
  employmentLabels, localDate, maritalStatusLabels, maxBorrowers, newId, serviceTypeLabels, yearsSince,
  creditHistoryLabels, type Application, type Borrower, type Client, type Employment,
} from '../storage/crm'
import { ApplicationTotals, BorrowerApplicationFields, caseAmountInput } from './ApplicationFields'
import { primaryIncomeSource } from '../calculations/clientInput'
import { MixPreferencesFields } from './MixPreferencesFields'
import { SubmissionFields } from './SubmissionFields'
import { dealTypes, type DealType } from '../storage/preferences'

const emptyBorrower: Borrower = { name: '', income: '', employment: 'salaried', commitments: '' }

export function applicationIdentityProblem(client: Client) {
  const index = client.borrowers.findIndex(borrower => borrower.identityNumber && !/^\d{9}$/.test(borrower.identityNumber))
  return index === -1 ? '' : `מספר תעודת הזהות של לווה ${index + 1} צריך לכלול 9 ספרות.`
}

export function ApplicationEditor({ form, canEditIdentity, banks, onChange: set }: {
  form: Client
  canEditIdentity: boolean
  banks?: readonly string[]
  onChange: (change: Partial<Client>) => void
}) {
  const [borrowerKeys, setBorrowerKeys] = useState(() => form.borrowers.map(() => newId()))
  const setBorrower = (index: number, change: Partial<Borrower>) =>
    set({ borrowers: form.borrowers.map((item, position) => position === index ? { ...item, ...change } : item) })
  const setApplication = (change: Partial<Application>) => set({ application: { ...form.application, ...change } })
  const amount = caseAmountInput
  const application = form.application ?? {}
  const grouped = (value: string) => value && Number(value).toLocaleString('en-US')

  return (
    <div className="application-editor">
      <section className="panel calc-form">
        <div className="case-detail-group case-deal-fields" role="group" aria-labelledby="case-deal-fields">
          <h3 id="case-deal-fields"><House size={17} aria-hidden="true" />סכומי העסקה</h3>
          <div className="case-detail-fields">
            <label className="calc-field">מחיר הרכישה (₪)<input inputMode="numeric" value={grouped(form.price)} onChange={event => set({ price: amount(event.target.value) })} /></label>
            <label className="calc-field">סכום הלוואה (₪)<input inputMode="numeric" value={grouped(form.loan)} onChange={event => set({ loan: amount(event.target.value) })} /></label>
            <label className="calc-field case-bank-value">
              <span>שווי מוכר לבנק (₪) <small>רשות</small></span>
              <input inputMode="numeric" value={grouped(form.recognizedValue ?? '')}
                onChange={event => set({ recognizedValue: amount(event.target.value).replace(/^0$/, '') })} />
            </label>
          </div>
        </div>
      </section>
      <section className="panel calc-form" aria-labelledby="case-feasibility-fields">
        <h3 id="case-feasibility-fields">לבדיקת היתכנות</h3>
        <div className="mix-fields">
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
          <label className="calc-field">היסטוריית אשראי
            <select value={application.creditHistory ?? ''} onChange={event => setApplication({
              creditHistory: (event.target.value || undefined) as Application['creditHistory'],
            })}>
              <option value="">בחירה</option>
              {Object.entries(creditHistoryLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div>
        {application.creditHistory === 'issues' && <label className="calc-field">פירוט בעיות האשראי
          <textarea rows={2} maxLength={500} value={application.creditNotes ?? ''}
            onChange={event => setApplication({ creditNotes: event.target.value })} />
        </label>}
        <p className="financing-hint">תאריך לידה, הלוואות קיימות ושומות מס נמצאים בפרטי כל לווה.</p>
      </section>
      <MixPreferencesFields value={application.mixPreferences} onChange={mixPreferences => setApplication({ mixPreferences })} />
      <SubmissionFields value={application.submission} banks={banks} onChange={submission => setApplication({ submission })} />
      <details className="panel overview-disclosure">
        <summary><strong>מטרת ההלוואה ופרטי הנכס</strong><ChevronDown size={16} aria-hidden="true" /></summary>
        <div className="mix-fields">
          {([['purpose', 'מטרת ההלוואה', 100], ['dealType', 'סוג עסקה', 100],
            ['propertyLocation', 'מיקום הנכס', 160]] as const).map(([key, label, maxLength]) =>
            <label className="calc-field" key={key}>{label}
              <input value={application[key] ?? ''} maxLength={maxLength}
                onChange={event => setApplication({ [key]: event.target.value })} />
            </label>)}
        </div>
      </details>
      {form.borrowers.map((borrower, index) => (
        <fieldset className="panel calc-form borrower" key={borrowerKeys[index]}>
          <legend>לווה {index + 1}</legend>
          <div className="mix-fields">
            <label className="calc-field">שם<input value={borrower.name} maxLength={80} onChange={event => setBorrower(index, { name: event.target.value })} /></label>
            <label className="calc-field">תעסוקה
              <select value={borrower.employment} onChange={event => setBorrower(index, { employment: event.target.value as Employment })}>
                {(Object.keys(employmentLabels) as Employment[]).map(item => <option key={item} value={item}>{employmentLabels[item]}</option>)}
              </select>
            </label>
            <label className="calc-field">הכנסה נטו לחודש (₪)<input inputMode="numeric" disabled={primaryIncomeSource(borrower) !== 'manual'} value={grouped(borrower.income)} onChange={event => setBorrower(index, { income: amount(event.target.value) })} /></label>
            <label className="calc-field">התחייבויות לחודש (₪)<input inputMode="numeric" disabled={Boolean(borrower.loans?.length)} value={grouped(borrower.commitments)} onChange={event => setBorrower(index, { commitments: amount(event.target.value) })} /></label>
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
        <div className="calc-form">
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
          {form.borrowers.map((borrower, index) => <fieldset className="calc-field-group" key={borrowerKeys[index]}>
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
      </details>
      <ApplicationTotals client={form} />
    </div>
  )
}
