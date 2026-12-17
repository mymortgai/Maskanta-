import { useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowRight, ChevronLeft, CircleAlert, CircleCheck, FileText, Handshake, Heart, House, Landmark, Layers, ListChecks, Plus,
  Trash2, Users, Wallet, type LucideIcon,
} from 'lucide-react'
import type { Vault } from '../storage/useVault'
import { localDate, logged, maxBorrowers, newId, type Client } from '../storage/crm'
import { bankList } from '../storage/workspace'
import { useBankData } from '../storage/BankData'
import { applicationSummary, feasibility } from '../calculations/clientInput'
import { formatMoney } from '../calculations/display'
import {
  caseSectionLabels, completion, sectionsOf, sectionStates, type CaseSection, type SectionState,
} from '../calculations/caseSections'
import { FeasibilityCheck } from './FeasibilityCheck'
import { BorrowerIncomeFields, BorrowerLoanFields, BorrowerPersonalFields } from './ApplicationFields'
import {
  applicationIdentityProblem, borrowerSetter, BorrowerNameFields, CommitmentsInput, CreditFields, DealAmountFields,
  EligibilityFields, emptyBorrower, IncomeInput, PropertyFields, PurposeFields,
} from './ApplicationEditor'
import { MixPreferencesFields } from './MixPreferencesFields'
import { SubmissionFields } from './SubmissionFields'

const icons: Record<CaseSection, LucideIcon> = {
  borrowers: Users, deal: House, income: Wallet, commitments: ListChecks,
  mix: Layers, submission: Landmark, eligibility: Heart, handoff: Handshake,
}
const cash = (value?: number) => value === undefined ? '—' : formatMoney(Math.round(value), 0)
const sectionLink = (client: Client, key?: CaseSection) => `#client/${client.id}/data${key ? `/${key}` : ''}`

function update(vault: Vault, id: string, change: (client: Client) => Client) {
  return vault.crm(crm => ({ ...crm, clients: crm.clients.map(item => item.id === id ? change(item) : item) }))
}

// The case whose data summary was shown last, so that leaving an editor can step back to it.
let summaryShown: string | undefined

function SectionCard({ client, state }: { client: Client; state: SectionState }) {
  const Icon = icons[state.key]
  return <a className={`data-card data-card-${state.key}`} href={sectionLink(client, state.key)}>
    <span className="data-card-head">
      <strong>{state.label}</strong>
      <span className="data-card-icon"><Icon size={16} aria-hidden="true" /></span>
    </span>
    <span className="data-card-value">{state.value || 'טרם הוזן'}</span>
    {state.done
      ? <span className="data-card-status done"><CircleCheck size={14} aria-hidden="true" />הושלם</span>
      : <span className="data-card-status"><CircleAlert size={14} aria-hidden="true" />
        חסר: {state.missing.slice(0, 2).join(', ')}{state.missing.length > 2 && ` ועוד ${state.missing.length - 2}`}</span>}
  </a>
}

/** The data tab: key numbers, how complete the case is, and a card per category. */
export function CaseDataSummary({ vault, client }: { vault: Vault; client: Client }) {
  summaryShown = client.id
  const [showMissing, setShowMissing] = useState(false)
  const [removing, setRemoving] = useState(false)
  const { limits } = useBankData()
  const result = feasibility(client, limits, vault.data?.preferences?.target, localDate())
  const states = sectionStates(client)
  const progress = completion(states)
  const needed = states.filter(state => state.needed)
  const later = states.filter(state => !state.needed)
  const gaps = states.filter(state => !state.done && !state.optional)
  const missingCount = gaps.reduce((sum, state) => sum + state.missing.length, 0)

  async function remove() {
    if (await vault.crm(crm => ({
      clients: crm.clients.filter(item => item.id !== client.id),
      meetings: crm.meetings.filter(item => item.clientId !== client.id),
      tasks: crm.tasks.filter(item => item.clientId !== client.id),
      proposals: crm.proposals.filter(item => item.clientId !== client.id),
    }))) window.location.hash = 'clients'
  }

  return (
    <div className="case-section case-data-reader">
      <section className="panel case-overview-facts data-summary" aria-labelledby="case-data-summary">
        <h2 id="case-data-summary">סיכום נתוני הלקוח</h2>
        <dl className="case-facts data-key-facts">
          <div><dt>משכנתא מבוקשת</dt><dd><bdi>{cash(Number(client.loan) || undefined)}</bdi></dd></div>
          <div><dt>שיעור מימון</dt><dd><bdi>{result.ltv === undefined ? '—' : `${result.ltv.toFixed(2)}%`}</bdi>
            {result.ltvLimit !== undefined && <small className={result.ltvOver ? 'feasibility-warn' : 'feasibility-ok'}> מתוך <bdi>{result.ltvLimit}%</bdi></small>}
          </dd></div>
          <div><dt>הכנסה פנויה</dt><dd><bdi>{cash(result.disposable)}</bdi></dd></div>
          <div><dt>החזר מרבי</dt><dd><bdi>{cash(result.maxPayment)}</bdi></dd></div>
        </dl>
        <div className="data-progress">
          <p><strong>הנתונים מלאים ב־<bdi dir="ltr">{progress.percent}%</bdi></strong>
            <span><bdi>{progress.done}</bdi> מתוך <bdi>{progress.total}</bdi> קטגוריות</span></p>
          <div className="data-progress-bar" role="progressbar" aria-label="השלמת הנתונים"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}>
            <span style={{ width: `${progress.percent}%` }} />
          </div>
        </div>
        <div className="data-actions">
          <a className="calculate-button" href={`#client/${client.id}/application-report`}>
            <FileText size={16} aria-hidden="true" />סיכום בקשה (PDF)
          </a>
          {missingCount > 0 && <button type="button" className="pill secondary-action" aria-expanded={showMissing}
            onClick={() => setShowMissing(!showMissing)}>{`מה חסר? (${missingCount})`}</button>}
        </div>
        {showMissing && <ul className="data-missing">
          {gaps.map(state => <li key={state.key}>
            <a href={sectionLink(client, state.key)}><strong>{state.label}</strong>: {state.missing.join(', ')}</a>
          </li>)}
        </ul>}
      </section>
      {vault.error && <p role="alert" className="form-error">{vault.error}</p>}
      {needed.length > 0 && <>
        <h2 className="data-group-title">נדרש לשלב הנוכחי</h2>
        <div className="data-cards">{needed.map(state => <SectionCard key={state.key} client={client} state={state} />)}</div>
      </>}
      {later.length > 0 && <>
        <h2 className="data-group-title">לשלבים הבאים</h2>
        <div className="data-cards">{later.map(state => <SectionCard key={state.key} client={client} state={state} />)}</div>
      </>}
      <p className="financing-hint data-hint">לחיצה על כרטיס פותחת עריכה של הקטגוריה בלבד.</p>
      <FeasibilityCheck client={client} target={vault.data?.preferences?.target} />
      <section className="panel danger-zone">
        <h2>מחיקת התיק</h2>
        {removing ? <>
          <p>למחוק את {client.name} עם הפגישות והמשימות שלו? אי אפשר לבטל.</p>
          <div className="entry-actions">
            <button type="button" className="pill secondary-action mix-remove" disabled={vault.busy} onClick={() => void remove()}>אישור מחיקה</button>
            <button type="button" className="pill secondary-action" onClick={() => setRemoving(false)}>ביטול</button>
          </div>
        </> : <button type="button" className="pill secondary-action mix-remove" onClick={() => setRemoving(true)}><Trash2 size={16} aria-hidden="true" /> מחיקת התיק</button>}
      </section>
    </div>
  )
}

/** Edits one category of the case data, then returns to the summary or moves to the next category. */
export function CaseSectionEditor({ vault, client, section }: { vault: Vault; client: Client; section: CaseSection }) {
  const [form, setForm] = useState(client)
  const [problem, setProblem] = useState('')
  const [borrowerKeys, setBorrowerKeys] = useState(() => client.borrowers.map(() => newId()))
  const set = (change: Partial<Client>) => { setProblem(''); setForm(current => ({ ...current, ...change })) }
  const props = { form, onChange: set }
  const setBorrower = borrowerSetter(props)
  const order = sectionsOf(form)
  const next = order.at(order.indexOf(section) + 1)
  const states = sectionStates(form)
  const changed = JSON.stringify(form) !== JSON.stringify(client)
  const summary = applicationSummary(form)

  async function save(target?: CaseSection) {
    // Moving between categories replaces the history entry, so the phone's back button returns to the summary.
    const go = () => target === undefined && summaryShown === client.id
      ? window.history.back()
      : window.location.replace(sectionLink(client, target))
    if (!changed) return go()
    if (!form.name.trim()) { setProblem('יש למלא את שם הלקוח.'); return }
    const invalid = applicationIdentityProblem(form)
    if (invalid) { setProblem(invalid); return }
    const { phone, price, recognizedValue, loan, borrowers, application, handoff } = form
    if (await update(vault, client.id, item => logged({
      ...item, name: form.name.trim(), phone, price, recognizedValue, loan, borrowers, application, handoff,
    }, `הנתונים עודכנו: ${caseSectionLabels[section]}`))) go()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void save()
  }

  const perBorrower = (render: (index: number) => ReactNode) => form.borrowers.map((borrower, index) =>
    <fieldset className="panel calc-form borrower" key={borrowerKeys[index]}>
      <legend>לווה {index + 1}{borrower.name.trim() && <> · {borrower.name}</>}</legend>
      {render(index)}
    </fieldset>)

  const total = (label: string, value: string) => <section className="panel data-total">
    <span>{label}</span><strong><bdi>{value}</bdi></strong>
  </section>

  return (
    <form className="case-section case-section-editor" onSubmit={submit}>
      <a className="back" href={sectionLink(client)}><ArrowRight size={17} aria-hidden="true" /> חזרה לסיכום{changed && ' (בלי לשמור)'}</a>
      <nav className="data-chips" aria-label="קטגוריות הנתונים">
        {states.map(state => <button key={state.key} type="button" aria-current={state.key === section ? 'page' : undefined}
          disabled={vault.busy} onClick={() => state.key !== section && void save(state.key)}>
          {state.label}{state.done && <CircleCheck size={13} aria-label="הושלם" />}
        </button>)}
      </nav>
      <h2 className="data-section-title">{caseSectionLabels[section]}</h2>

      {section === 'borrowers' && <>
        <section className="panel calc-form">
          <h3>פרטי התיק</h3>
          <div className="mix-fields">
            <label className="calc-field">שם הלקוח<input value={form.name} maxLength={80} required onChange={event => set({ name: event.target.value })} /></label>
            <label className="calc-field">טלפון<input type="tel" value={form.phone} maxLength={30} onChange={event => set({ phone: event.target.value })} /></label>
          </div>
        </section>
        {perBorrower(index => <>
          <div className="mix-fields">
            <BorrowerNameFields borrower={form.borrowers[index]} onChange={change => setBorrower(index, change)} />
          </div>
          <BorrowerPersonalFields bare borrower={form.borrowers[index]} canEditIdentity={vault.documentAccess}
            onChange={change => setBorrower(index, change)} />
          {form.borrowers.length > 1 && <button type="button" className="pill secondary-action mix-remove" onClick={() => {
            setBorrowerKeys(keys => keys.filter((_, position) => position !== index))
            set({ borrowers: form.borrowers.filter((_, position) => position !== index) })
          }}>הסרת לווה</button>}
        </>)}
        {form.borrowers.length < maxBorrowers && <button type="button" className="pill secondary-action mix-add-track" onClick={() => {
          setBorrowerKeys(keys => [...keys, newId()])
          set({ borrowers: [...form.borrowers, emptyBorrower] })
        }}><Plus size={17} aria-hidden="true" /> הוספת לווה</button>}
      </>}

      {section === 'deal' && <>
        <section className="panel calc-form">
          <h3>סכומי העסקה</h3>
          <DealAmountFields {...props} />
          <div className="mix-fields"><PropertyFields {...props} /></div>
        </section>
        <section className="panel calc-form">
          <h3>מטרת ההלוואה ופרטי הנכס</h3>
          <PurposeFields {...props} />
        </section>
        {total(form.recognizedValue ? 'שיעור מימון לפי שווי מוכר' : 'שיעור מימון לפי מחיר חוזה',
          summary.financingRatio === undefined ? '—' : `${summary.financingRatio.toFixed(2)}%`)}
      </>}

      {section === 'income' && <>
        {perBorrower(index => <>
          <div className="mix-fields"><IncomeInput borrower={form.borrowers[index]} onChange={change => setBorrower(index, change)} /></div>
          <BorrowerIncomeFields bare borrower={form.borrowers[index]} onChange={change => setBorrower(index, change)} />
        </>)}
        {total('סך הכנסות נטו', cash(summary.income))}
      </>}

      {section === 'commitments' && <>
        {perBorrower(index => <>
          <div className="mix-fields"><CommitmentsInput borrower={form.borrowers[index]} onChange={change => setBorrower(index, change)} /></div>
          <BorrowerLoanFields bare borrower={form.borrowers[index]} onChange={change => setBorrower(index, change)} />
        </>)}
        <section className="panel calc-form"><CreditFields {...props} /></section>
        {total('סך התחייבויות לחודש', cash(summary.commitments))}
        {summary.commitments === undefined && <p className="financing-hint">אם אין התחייבויות, הזן 0.</p>}
      </>}

      {section === 'mix' && <MixPreferencesFields bare value={form.application?.mixPreferences}
        onChange={mixPreferences => set({ application: { ...form.application, mixPreferences } })} />}

      {section === 'submission' && <SubmissionFields bare value={form.application?.submission} banks={bankList(vault.data?.workspace)}
        onChange={submission => set({ application: { ...form.application, submission } })} />}

      {section === 'eligibility' && <section className="panel"><EligibilityFields {...props} keys={borrowerKeys} /></section>}

      {section === 'handoff' && (form.handoff ? <section className="panel calc-form">
        <label className="calc-field">מה כבר נעשה
          <textarea rows={3} value={form.handoff.context} maxLength={1000}
            onChange={event => form.handoff && set({ handoff: { ...form.handoff, context: event.target.value } })} />
        </label>
        <label className="calc-field">שכר טרחה מוסכם
          <input value={form.handoff.feeAgreement} maxLength={160}
            onChange={event => form.handoff && set({ handoff: { ...form.handoff, feeAgreement: event.target.value } })} />
        </label>
      </section> : <p className="panel quiet">התיק לא הועבר משותף.</p>)}

      {problem && <p role="alert" className="form-error">{problem}</p>}
      {vault.error && <p role="alert" className="form-error">{vault.error}</p>}
      <div className="entry-actions case-edit-actions data-edit-actions">
        <button className="calculate-button" type="submit" disabled={vault.busy}>{changed ? 'שמירה וחזרה לסיכום' : 'חזרה לסיכום'}</button>
        {next && <button type="button" className="pill secondary-action" disabled={vault.busy} onClick={() => void save(next)}>
          הבא: {caseSectionLabels[next]} <ChevronLeft size={15} aria-hidden="true" />
        </button>}
      </div>
    </form>
  )
}
