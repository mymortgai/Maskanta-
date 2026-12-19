import { useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowRight, ChevronDown, ChevronLeft, CircleAlert, CircleCheck, FileText, Handshake, Heart, House, Landmark, Layers, ListChecks, Plus,
  ShieldCheck, Trash2, Users, Wallet, type LucideIcon,
} from 'lucide-react'
import type { Vault } from '../storage/useVault'
import {
  guarantorKindLabels, guarantorRelationLabels, localDate, logged, maritalStatusLabels, maxBorrowers, maxGuarantors, newId, stageLabels,
  type Stage, type Borrower, type Client, type Guarantor,
} from '../storage/crm'
import { bankList } from '../storage/workspace'
import { useBankData } from '../storage/BankData'
import { applicationSummary, feasibility } from '../calculations/clientInput'
import { formatMoney } from '../calculations/display'
import {
  caseSectionLabels, completion, sectionsOf, sectionStates, type CaseSection, type SectionState,
} from '../calculations/caseSections'
import { FeasibilityNotes } from './FeasibilityCheck'
import { BorrowerIncomeFields, BorrowerLoanFields, BorrowerPersonalFields } from './ApplicationFields'
import {
  applicationIdentityProblem, borrowerSetter, BorrowerNameFields, CommitmentsInput, CreditFields, DealAmountFields,
  EligibilityFields, emptyBorrower, IncomeInput, PropertyFields, PurposeFields,
} from './ApplicationEditor'
import { MixPreferencesFields } from './MixPreferencesFields'
import { crmOf } from './crmShared'
import { caseStages, type StageStep } from '../calculations/stageProgress'
import { SubmissionFields } from './SubmissionFields'
import { BorrowerEditFields, BorrowersView } from './BorrowersPage'
import { DealView } from './DealPage'

const icons: Record<CaseSection, LucideIcon> = {
  borrowers: Users, guarantors: ShieldCheck, deal: House, income: Wallet, commitments: ListChecks,
  mix: Layers, submission: Landmark, eligibility: Heart, handoff: Handshake,
}
const cash = (value?: number) => value === undefined ? '—' : formatMoney(Math.round(value), 0)
const sectionLink = (client: Client, key?: CaseSection) => `#client/${client.id}/data${key ? `/${key}` : ''}`

function update(vault: Vault, id: string, change: (client: Client) => Client) {
  return vault.crm(crm => ({ ...crm, clients: crm.clients.map(item => item.id === id ? change(item) : item) }))
}

// The case whose data summary was shown last, so that leaving an editor can step back to it.
let summaryShown: string | undefined

function SectionRow({ client, state }: { client: Client; state: SectionState }) {
  const Icon = icons[state.key]
  return <li><a className={`data-row data-row-${state.key}`} href={sectionLink(client, state.key)}>
    <span className="data-row-icon"><Icon size={17} aria-hidden="true" /></span>
    <span className="data-row-main">
      <strong>{state.label}</strong>
      <span className="data-row-value">{state.value || 'טרם הוזן'}</span>
      {!state.done && <small className="data-row-missing">
        חסר: {state.missing.slice(0, 2).join(', ')}{state.missing.length > 2 && ` ועוד ${state.missing.length - 2}`}</small>}
    </span>
    {state.done
      ? <CircleCheck className="data-row-status done" size={19} aria-label="הושלם" />
      : <CircleAlert className="data-row-status" size={19} aria-label="חסרים פרטים" />}
    <ChevronLeft className="data-row-chevron" size={17} aria-hidden="true" />
  </a></li>
}

const workTab: Partial<Record<Stage, string>> = {
  mix: 'mixes', submitted: 'offers', offers: 'offers', negotiation: 'offers', approval: 'closing', closed: 'closing',
}

function StageItem({ client, step, index }: { client: Client; step: StageStep; index: number }) {
  const open = [...step.sections.filter(state => !state.done && state.key !== 'eligibility').map(state => state.missing.length),
    ...step.work.filter(item => !item.done).map(() => 1)].reduce((sum, count) => sum + count, 0)
  const status = step.done ? 'בוצע' : step.position === 'past' ? 'עבר בלי שהושלם'
    : step.position === 'current' ? open ? `${open === 1 ? 'נשאר פרט אחד' : `נשארו ${open} פרטים`}` : 'בעבודה' : ''
  const tab = workTab[step.stage]
  return <li className={`stage-step ${step.position}${step.done ? ' done' : ''}`}>
    <details open={step.position === 'current'}>
      <summary>
        <span className="stage-step-mark" aria-hidden="true">{step.done ? <CircleCheck size={20} /> : step.position === 'past' ? <CircleAlert size={20} /> : <bdi>{index + 1}</bdi>}</span>
        <span className="stage-step-title"><strong>{step.done ? `${index + 1}. ` : ''}{step.label}</strong>{status && <small>{status}</small>}</span>
        <ChevronDown className="stage-step-chevron" size={18} aria-hidden="true" />
      </summary>
      <ul className="stage-step-items">
        {step.sections.map(state => <SectionRow key={state.key} client={client} state={state} />)}
        {step.work.map(item => <li key={item.label}><a className="data-row stage-work" href={tab ? `#client/${client.id}/${tab}` : undefined}>
          <span className="data-row-main"><strong>{item.label}</strong>
            {item.detail && <span className="data-row-value">{item.detail}</span>}</span>
          {item.done ? <CircleCheck className="data-row-status done" size={19} aria-label="בוצע" />
            : <CircleAlert className="data-row-status" size={19} aria-label="פתוח" />}
          <ChevronLeft className="data-row-chevron" size={17} aria-hidden="true" />
        </a></li>)}
      </ul>
    </details>
  </li>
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
  const crm = crmOf(vault)
  const steps = crm ? caseStages(crm, client, limits) : []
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
        <h2 id="case-data-summary">סיכום ובדיקת היתכנות</h2>
        <dl className="case-facts data-key-facts">
          <div><dt>משכנתא מבוקשת</dt><dd><bdi>{cash(Number(client.loan) || undefined)}</bdi>
            {result.maxLoan !== undefined && <small className={result.ltvOver ? 'feasibility-warn' : 'feasibility-ok'}> מתוך <bdi>{cash(result.maxLoan)}</bdi></small>}
          </dd></div>
          <div><dt>שיעור מימון</dt><dd><bdi>{result.ltv === undefined ? '—' : `${result.ltv.toFixed(1)}%`}</bdi>
            {result.ltvLimit !== undefined && <small className={result.ltvOver ? 'feasibility-warn' : 'feasibility-ok'}> מתוך <bdi>{result.ltvLimit}%</bdi></small>}
          </dd></div>
          <div><dt>{result.support ? 'הכנסה פנויה כולל ערב תומך' : 'הכנסה פנויה'}</dt><dd><bdi>{cash(result.disposable)}</bdi></dd></div>
          <div><dt>החזר מרבי{result.ptiLimit !== undefined && <> · <bdi>{result.ptiLimit}%</bdi></>}</dt><dd><bdi>{cash(result.maxPayment)}</bdi></dd></div>
        </dl>
        <FeasibilityNotes client={client} target={vault.data?.preferences?.target} />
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
            onClick={() => setShowMissing(!showMissing)}>{missingCount === 1 ? 'פרט אחד חסר' : `${missingCount} פרטים חסרים`}</button>}
        </div>
        {showMissing && <ul className="data-missing">
          {gaps.map(state => <li key={state.key}>
            <a href={sectionLink(client, state.key)}><strong>{state.label}</strong>: {state.missing.join(', ')}</a>
          </li>)}
        </ul>}
      </section>
      {vault.error && <p role="alert" className="form-error">{vault.error}</p>}
      {client.handoff && <a className="data-handoff" href={sectionLink(client, 'handoff')}>
        <Handshake size={16} aria-hidden="true" />תיק משותף · התקבל בשלב {stageLabels[client.handoff.receivedStage]}
        <ChevronLeft size={16} aria-hidden="true" /></a>}
      <section className="panel stage-path" aria-labelledby="stage-path">
        <h2 id="stage-path">שלבי התיק</h2>
        <ol>{steps.map((step, index) => <StageItem key={step.stage} client={client} step={step} index={index} />)}</ol>
      </section>
      <div className="data-remove">
        {removing ? <div className="saved-confirm">
          <p>למחוק את {client.name} עם הפגישות והמשימות שלו? אי אפשר לבטל.</p>
          <div className="entry-actions">
            <button type="button" className="pill secondary-action mix-remove" disabled={vault.busy} onClick={() => void remove()}>אישור מחיקה</button>
            <button type="button" className="pill secondary-action" onClick={() => setRemoving(false)}>ביטול</button>
          </div>
        </div> : <button type="button" className="data-remove-link" onClick={() => setRemoving(true)}><Trash2 size={15} aria-hidden="true" />מחיקת התיק</button>}
      </div>
    </div>
  )
}

/** Edits one category of the case data, then returns to the summary or moves to the next category. */
export function CaseSectionEditor({ vault, client, section }: { vault: Vault; client: Client; section: CaseSection }) {
  const [form, setForm] = useState(client)
  const [problem, setProblem] = useState('')
  const [borrowerKeys, setBorrowerKeys] = useState(() => client.borrowers.map(() => newId()))
  // The borrowers and the deal open as cards to read; the other categories open as forms.
  const viewable = section === 'borrowers' || section === 'deal'
  const [editing, setEditing] = useState(!viewable)
  const [guarantorKeys, setGuarantorKeys] = useState(() => (client.guarantors ?? []).map(() => newId()))
  const guarantors = form.guarantors ?? []
  const setGuarantor = (index: number, change: Partial<Guarantor> | Partial<Borrower>) =>
    set({ guarantors: guarantors.map((item, position) => position === index ? { ...item, ...change } : item) })
  const set = (change: Partial<Client>) => { setProblem(''); setForm(current => ({ ...current, ...change })) }
  const props = { form, onChange: set }
  const setBorrower = borrowerSetter(props)
  const order = sectionsOf(form)
  const next = order.at(order.indexOf(section) + 1)
  const states = sectionStates(form)
  // Only what the editor saves counts as a change (saving also adds a log entry to the case).
  const saved = (item: Client) => JSON.stringify([item.name, item.phone, item.price, item.recognizedValue, item.loan,
    item.borrowers, item.guarantors?.length ? item.guarantors : undefined, item.application, item.handoff])
  const changed = saved(form) !== saved(client)
  const summary = applicationSummary(form)

  async function save(target?: CaseSection, stay = false) {
    // Moving between categories replaces the history entry, so the phone's back button returns to the summary.
    const go = () => target === undefined && summaryShown === client.id
      ? window.history.back()
      : window.location.replace(sectionLink(client, target))
    if (!changed) return stay ? setEditing(false) : go()
    if (!form.name.trim()) { setProblem('יש למלא את שם הלקוח.'); return }
    const invalid = applicationIdentityProblem(form)
    if (invalid) { setProblem(invalid); return }
    const { phone, price, recognizedValue, loan, borrowers, application, handoff } = form
    const guarantors = form.guarantors?.length ? form.guarantors : undefined
    if (await update(vault, client.id, item => logged({
      ...item, name: form.name.trim(), phone, price, recognizedValue, loan, borrowers, guarantors, application, handoff,
    }, `הנתונים עודכנו: ${caseSectionLabels[section]}`))) {
      if (stay) setEditing(false)
      else go()
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void save(undefined, viewable && editing)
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
      <a className="back case-compact-back" href={sectionLink(client)}><ArrowRight size={17} aria-hidden="true" />
        <span><strong>{client.name}</strong> · נתונים{changed && ' (בלי לשמור)'}</span></a>
      <nav className="data-chips" aria-label="קטגוריות הנתונים">
        {states.map(state => <button key={state.key} type="button" aria-current={state.key === section ? 'page' : undefined}
          disabled={vault.busy} onClick={() => state.key !== section && void save(state.key)}>
          {state.label}{state.done && <CircleCheck size={13} aria-label="הושלם" />}
        </button>)}
      </nav>
      <h2 className="data-section-title">{caseSectionLabels[section]}</h2>

      {section === 'borrowers' && (editing ? <>
        {form.borrowers.map((borrower, index) => <fieldset className="panel calc-form borrower" key={borrowerKeys[index]}>
          <legend>לווה {index + 1}{(index === 0 ? borrower.name.trim() || form.name : borrower.name).trim() && <> · {index === 0 ? borrower.name.trim() || form.name : borrower.name}</>}</legend>
          <BorrowerEditFields form={form} index={index} canEditIdentity={vault.documentAccess}
            onBorrower={change => setBorrower(index, change)} onCase={set} />
          {form.borrowers.length > 1 && <button type="button" className="pill secondary-action mix-remove" onClick={() => {
            setBorrowerKeys(keys => keys.filter((_, position) => position !== index))
            set({ borrowers: form.borrowers.filter((_, position) => position !== index) })
          }}>הסרת לווה</button>}
        </fieldset>)}
        {form.borrowers.length < maxBorrowers && <button type="button" className="pill secondary-action mix-add-track" onClick={() => {
          setBorrowerKeys(keys => [...keys, newId()])
          set({ borrowers: [...form.borrowers, emptyBorrower] })
        }}><Plus size={17} aria-hidden="true" /> הוספת לווה</button>}
      </> : <BorrowersView client={form} onEdit={() => setEditing(true)} />)}

      {section === 'guarantors' && <>
        <p className="financing-hint">ערב רגיל חותם על הערבות בלבד. הכנסה של ערב תומך נכנסת לחישוב יחס ההחזר.</p>
        {guarantors.map((guarantor, index) => <fieldset className="panel calc-form borrower" key={guarantorKeys[index]}>
          <legend>ערב {index + 1}{guarantor.name.trim() && <> · {guarantor.name}</>}</legend>
          <div className="mix-fields">
            <label className="calc-field">סוג הערבות
              <select value={guarantor.kind} onChange={event => setGuarantor(index, { kind: event.target.value as Guarantor['kind'] })}>
                {(Object.keys(guarantorKindLabels) as Guarantor['kind'][]).map(item => <option key={item} value={item}>{guarantorKindLabels[item]}</option>)}
              </select>
            </label>
            <label className="calc-field">קרבה ללווים
              <select value={guarantor.relation ?? ''} onChange={event => setGuarantor(index, { relation: (event.target.value || undefined) as Guarantor['relation'] })}>
                <option value="">בחירה</option>
                {(Object.keys(guarantorRelationLabels) as NonNullable<Guarantor['relation']>[]).map(item => <option key={item} value={item}>{guarantorRelationLabels[item]}</option>)}
              </select>
            </label>
            <BorrowerNameFields borrower={guarantor} onChange={change => setGuarantor(index, change)} />
            <label className="calc-field">מצב משפחתי
              <select value={guarantor.maritalStatus ?? ''} onChange={event => setGuarantor(index, { maritalStatus: (event.target.value || undefined) as Guarantor['maritalStatus'] })}>
                <option value="">בחירה</option>
                {(Object.keys(maritalStatusLabels) as NonNullable<Guarantor['maritalStatus']>[]).map(item => <option key={item} value={item}>{maritalStatusLabels[item]}</option>)}
              </select>
            </label>
          </div>
          <label className="mix-check">
            <input type="checkbox" checked={guarantor.ownsProperty ?? false} onChange={event => setGuarantor(index, { ownsProperty: event.target.checked || undefined })} />
            יש לערב דירה בבעלותו
          </label>
          <h3>פרטים אישיים ותעסוקה</h3>
          <BorrowerPersonalFields bare person="הערב" borrower={guarantor} canEditIdentity={vault.documentAccess}
            onChange={change => setGuarantor(index, change)} />
          <h3>הכנסה</h3>
          <div className="mix-fields"><IncomeInput borrower={guarantor} onChange={change => setGuarantor(index, change)} /></div>
          <BorrowerIncomeFields bare borrower={guarantor} onChange={change => setGuarantor(index, change)} />
          <h3>התחייבויות</h3>
          <div className="mix-fields"><CommitmentsInput borrower={guarantor} onChange={change => setGuarantor(index, change)} /></div>
          <BorrowerLoanFields bare borrower={guarantor} onChange={change => setGuarantor(index, change)} />
          <button type="button" className="pill secondary-action mix-remove" onClick={() => {
            setGuarantorKeys(keys => keys.filter((_, position) => position !== index))
            set({ guarantors: guarantors.filter((_, position) => position !== index) })
          }}>הסרת ערב</button>
        </fieldset>)}
        {guarantors.length === 0 && <p className="panel quiet">אין ערב בתיק.</p>}
        {guarantors.length < maxGuarantors && <button type="button" className="pill secondary-action mix-add-track" onClick={() => {
          setGuarantorKeys(keys => [...keys, newId()])
          set({ guarantors: [...guarantors, { ...emptyBorrower, kind: 'regular' }] })
        }}><Plus size={17} aria-hidden="true" /> הוספת ערב</button>}
      </>}

      {section === 'deal' && (editing ? <>
        <section className="panel calc-form">
          <h3>סכומי העסקה</h3>
          <DealAmountFields {...props} />
          <div className="mix-fields"><PropertyFields {...props} /></div>
        </section>
        {total(form.recognizedValue ? 'שיעור מימון לפי שווי מוכר' : 'שיעור מימון לפי מחיר חוזה',
          summary.financingRatio === undefined ? '—' : `${summary.financingRatio.toFixed(1)}%`)}
        <section className="panel calc-form">
          <h3>מטרת ההלוואה ופרטי הנכס</h3>
          <PurposeFields {...props} />
        </section>
      </> : <DealView client={form} target={vault.data?.preferences?.target} onEdit={() => setEditing(true)} />)}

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
      </section> : <p className="panel quiet">התיק לא הועבר משותף.</p>)}

      {problem && <p role="alert" className="form-error">{problem}</p>}
      {vault.error && <p role="alert" className="form-error">{vault.error}</p>}
      {viewable && editing ? <div className="entry-actions case-edit-actions data-edit-actions">
        <button className="calculate-button" type="submit" disabled={vault.busy}>שמירה</button>
        <button type="button" className="pill secondary-action" onClick={() => { setForm(client); setEditing(false) }}>ביטול</button>
      </div> : <div className="entry-actions case-edit-actions data-edit-actions">
        <button className="calculate-button" type="submit" disabled={vault.busy}>{changed ? 'שמירה וחזרה לסיכום' : 'חזרה לסיכום'}</button>
        {next && <button type="button" className="pill secondary-action" disabled={vault.busy} onClick={() => void save(next)}>
          הבא: {caseSectionLabels[next]} <ChevronLeft size={15} aria-hidden="true" />
        </button>}
      </div>}
    </form>
  )
}
