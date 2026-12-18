import { useRef, useState, type FormEvent } from 'react'
import { bankList } from '../storage/workspace'
import { ArrowRight, ChevronDown, ClipboardList, MessageCircle, Phone, Search, X } from 'lucide-react'
import type { Vault } from '../storage/useVault'
import { attention, blankClient, localDate, newId, sortClients, stageLabels, stages, whatsappLink, type Client, type Stage } from '../storage/crm'
import { crmOf, dayLabel, Locked, money, StageChip } from './crmShared'
import { ApplicationEditor, applicationIdentityProblem } from './ApplicationEditor'
import { ApplicationPdfImport } from './ApplicationPdfImport'
import { mergeApplicationImport } from '../calculations/applicationImport'
import { groupDigits } from '../calculations/display'
import { caseAmountInput } from './ApplicationFields'
import { Income } from './Fees'

type Status = 'open' | 'closed' | 'all'
const statusLabels: Record<Status, string> = { open: 'פתוחים', closed: 'סגורים', all: 'הכול' }

/**
 * The clients list, or the income view. With `split` (wide screens) the list is a compact table
 * beside the open case, and `selected` marks that case's row.
 */
export function Clients({ vault, adding, income, query: initialQuery = '', stage: initialStage, split = false, selected }: {
  vault: Vault; adding: boolean; income?: boolean; query?: string; stage?: Stage; split?: boolean; selected?: string
}) {
  const view = income ? 'income' : 'cases'
  const [query, setQuery] = useState(initialQuery)
  const [status, setStatus] = useState<Status>(initialStage === 'closed' ? 'closed' : 'open')
  const [stage, setStage] = useState<Stage | ''>(initialStage ?? '')
  const crm = crmOf(vault)
  const today = localDate()

  if (!crm) return <><h1>לקוחות</h1><Locked vault={vault} /></>
  if (adding) return <NewClient vault={vault} />
  const term = query.trim()
  const matching = sortClients(crm.clients, crm.tasks, today).filter(client =>
    (!stage || client.stage === stage) && (!term || client.name.includes(term) || client.phone.includes(term)))
  const inStatus = (item: Status, client: Client) => item === 'all' || (item === 'closed') === (client.stage === 'closed')
  const shown = matching.filter(client => inStatus(status, client))

  return (
    <>
      <h1>לקוחות</h1>
      <div className="client-view" role="group" aria-label="תצוגה">
        <button type="button" aria-pressed={view === 'cases'} onClick={() => { window.location.hash = 'clients' }}>תיקים</button>
        <button type="button" aria-pressed={view === 'income'} onClick={() => { window.location.hash = 'clients/income' }}>הכנסות</button>
      </div>
      {view === 'income' ? <Income crm={crm} /> : <>
      <div className="client-filters">
        <label className="search"><Search size={19} aria-hidden="true" />
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label="חיפוש לקוח" placeholder="חיפוש לפי שם או טלפון" />
        </label>
        <div className="client-status" role="group" aria-label="סינון לפי סטטוס">
          {(Object.keys(statusLabels) as Status[]).map(item => (
            <button key={item} aria-pressed={status === item} onClick={() => setStatus(item)}>
              {statusLabels[item]} <bdi className="client-status-count">{matching.filter(client => inStatus(item, client)).length}</bdi>
            </button>
          ))}
        </div>
        {stage && <button type="button" className="client-stage-chip" onClick={() => setStage('')}
          aria-label={`ביטול הסינון לפי שלב: ${stageLabels[stage]}`}>שלב: {stageLabels[stage]}<X size={15} aria-hidden="true" /></button>}
      </div>
      {shown.length === 0 ? <p className="panel quiet section">{crm.clients.length ? 'לא נמצאו לקוחות.' : <>עדיין אין לקוחות. <a href="#clients/new">פתיחת לקוח חדש</a></>}</p> : split ?
        <div className="panel client-table">
          <div className="client-table-head" aria-hidden="true">
            <span>לקוח</span><span>שלב</span><span>הלוואה</span>
          </div>
          <ul aria-label="רשימת לקוחות">
          {shown.map(client => {
            const reason = attention(client, crm.tasks, today)
            return (
              <li key={client.id}><a className="client-table-row" href={`#client/${client.id}`} aria-current={selected === client.id ? 'page' : undefined}>
                <span className="client-table-name"><strong>{client.name}</strong>
                  <small className={!reason || reason === 'אין צעד הבא' ? undefined : reason.startsWith('ללא עדכון') ? 'attention-text' : 'late-text'}>
                    {reason && reason !== 'אין צעד הבא' ? reason : client.nextStep || (client.handoff ? 'תיק משותף' : 'אין צעד הבא')}
                  </small></span>
                <span><span className="visually-hidden">שלב: </span>{stageLabels[client.stage]}</span>
                <span>{client.loan ? <><span className="visually-hidden">הלוואה: </span><bdi>{Number(client.loan).toLocaleString('he-IL')}</bdi></> : <span aria-hidden="true">—</span>}</span>
              </a></li>
            )
          })}
          </ul>
        </div> :
        <ul className="row-list panel section client-list">{shown.map(client => {
          const reason = attention(client, crm.tasks, today)
          const late = reason && reason !== 'אין צעד הבא' && !reason.startsWith('ללא עדכון')
          const whatsapp = whatsappLink(client.phone)
          return (
            <li key={client.id} className="client-item">
              <a className="row-link client-row" href={`#client/${client.id}`}>
                <span className="client-row-heading">
                  <strong>{client.name}</strong>
                  <StageChip stage={client.stage} />
                </span>
                {client.stage !== 'closed' && <span className={`client-next${late ? ' late' : !client.nextStep ? ' missing' : ''}`}>
                  {late ? reason : null}{late && client.nextStep ? ' · ' : null}
                  {client.nextStep || (late ? null : 'אין צעד הבא')}
                  {client.nextDate && !late && <> · {dayLabel(client.nextDate)}</>}
                </span>}
                {(client.loan || client.handoff) && <span className="client-row-meta">
                  {client.loan && <bdi className="row-amount">{money(client.loan)}</bdi>}
                  {client.handoff && <span className="client-shared">משותף</span>}
                </span>}
              </a>
              {client.phone && <span className="client-contact">
                <a className="icon-button" href={`tel:${client.phone.replace(/[^\d+]/g, '')}`} aria-label={`חיוג אל ${client.name}`}><Phone size={18} /></a>
                {whatsapp && <a className="icon-button" href={whatsapp} target="_blank" rel="noreferrer" aria-label={`וואטסאפ אל ${client.name}`}><MessageCircle size={18} /></a>}
              </span>}
            </li>
          )
        })}</ul>}
      </>}
    </>
  )
}

function NewClient({ vault }: { vault: Vault }) {
  const [intakeMode, setIntakeMode] = useState<'manual' | 'pdf'>('manual')
  const [draft, setDraft] = useState(() => blankClient(''))
  const [problem, setProblem] = useState('')
  const [filledApplication, setFilledApplication] = useState(false)
  const [importRevision, setImportRevision] = useState(0)
  const applicationDetails = useRef<HTMLDetailsElement>(null)
  const canEditIdentity = vault.documentAccess
  const { name, phone } = draft
  const set = (change: Partial<Client>) => { setProblem(''); setDraft(current => ({ ...current, ...change })) }
  function setName(nextName: string) {
    const borrowers = draft.borrowers.map((borrower, index) =>
      index === 0 && borrower.name === name ? { ...borrower, name: nextName } : borrower)
    set({ name: nextName, borrowers })
  }
  const [shared, setShared] = useState(false)
  const [receivedStage, setReceivedStage] = useState<Stage>('first-meeting')
  const [context, setContext] = useState('')
  const [feeAmount, setFeeAmount] = useState('')
  const [taskTitle, setTaskTitle] = useState('')
  const [due, setDue] = useState('')

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (intakeMode !== 'manual' || !name.trim()) return
    const invalid = applicationIdentityProblem(draft)
    if (invalid) { setProblem(invalid); return }
    const { price, loan, recognizedValue, application, borrowers } = draft
    const client = { ...blankClient(name), price, loan, recognizedValue, application,
      borrowers: borrowers.map(borrower => ({ ...borrower, name: borrower.name.trim() })), phone: phone.trim(), ...(shared && {
      stage: receivedStage, ...(receivedStage === 'closed' && { closedAt: Date.now() }), handoff: { receivedStage, context: context.trim() },
      ...(feeAmount && { fee: { kind: 'shared' as const, amount: feeAmount, status: 'expected' as const } }),
    }) }
    const task = shared && taskTitle.trim() ? {
      id: newId(), clientId: client.id, title: taskTitle.trim(), stage: receivedStage,
      ...(due && { due }), done: false, created: Date.now(),
    } : undefined
    if (await vault.crm(crm => ({
      ...crm, clients: [client, ...crm.clients], tasks: task ? [task, ...crm.tasks] : crm.tasks,
    }))) window.location.hash = `client/${client.id}${filledApplication ? '/data' : ''}`
  }

  return (
    <>
      <a className="back" href="#clients"><ArrowRight size={17} aria-hidden="true" /> ללקוחות</a>
      <header className="page-header">
        <h1>לקוח חדש</h1>
        <p>אפשר לפתוח תיק עם שם ולהשלים פרטים בהמשך.</p>
      </header>
      <div className="intake-mode" role="group" aria-label="דרך פתיחת התיק">
        <button type="button" aria-pressed={intakeMode === 'manual'} onClick={() => setIntakeMode('manual')}>פתיחה ידנית</button>
        <button type="button" aria-pressed={intakeMode === 'pdf'} onClick={() => setIntakeMode('pdf')}>ייבוא PDF</button>
      </div>
      <form className="new-client wide-layout" onSubmit={create}>
        {intakeMode === 'pdf' && <ApplicationPdfImport canEditIdentity={canEditIdentity} onApply={(proposals, recognized) => {
          set(mergeApplicationImport(draft, proposals, canEditIdentity, recognized))
          setFilledApplication(true)
          setImportRevision(current => current + 1)
          setIntakeMode('manual')
          if (applicationDetails.current) applicationDetails.current.open = true
        }} />}
        <div className="new-client-manual" hidden={intakeMode === 'pdf'}>
          <section className="panel calc-form new-client-contact" aria-labelledby="new-client-contact">
            <h2 id="new-client-contact">פרטי קשר וסוג תיק</h2>
            <div className="case-detail-fields">
              <label className="calc-field">שם הלקוח
                <input value={name} maxLength={80} onChange={event => setName(event.target.value)} required />
              </label>
              <label className="calc-field">טלפון
                <input type="tel" inputMode="tel" value={phone} maxLength={30} onChange={event => set({ phone: event.target.value })} />
              </label>
            </div>
            <label className="calc-field">סוג תיק
              <select value={shared ? 'shared' : 'mine'} onChange={event => setShared(event.target.value === 'shared')}>
                <option value="mine">תיק שלי</option><option value="shared">תיק משותף</option>
              </select>
            </label>
          </section>
          {shared && <section className="panel calc-form">
            <h2>פרטי העברת התיק</h2>
            <label className="calc-field">שלב בקבלת התיק
              <select value={receivedStage} onChange={event => setReceivedStage(event.target.value as Stage)}>
                {stages.map(stage => <option key={stage} value={stage}>{stageLabels[stage]}</option>)}
              </select>
            </label>
            <label className="calc-field">מה כבר נעשה
              <textarea rows={3} value={context} maxLength={1000} onChange={event => setContext(event.target.value)} />
            </label>
            <label className="calc-field">משימה ראשונה באחריותי
              <input value={taskTitle} maxLength={160} onChange={event => setTaskTitle(event.target.value)} />
            </label>
            <label className="calc-field">תאריך יעד למשימה
              <input type="date" disabled={!taskTitle.trim()} value={due} onChange={event => setDue(event.target.value)} />
            </label>
            <label className="calc-field">הסכום שאני מקבל מהתיק (₪)
              <input inputMode="numeric" value={groupDigits(feeAmount)} placeholder="למשל 2,000" onChange={event => setFeeAmount(caseAmountInput(event.target.value))} />
            </label>
          </section>}
          <details ref={applicationDetails} className="overview-disclosure new-application">
            <summary className="panel">
              <span className="icon-tile mint"><ClipboardList size={19} aria-hidden="true" /></span>
              <span><strong>השלמת פרטי הבקשה (רשות)</strong><small>עסקה, לווים, הכנסות וזכאות</small></span>
              <ChevronDown className="new-application-chevron" size={18} aria-hidden="true" />
            </summary>
            <ApplicationEditor key={importRevision} form={draft} canEditIdentity={canEditIdentity} banks={bankList(vault.data?.workspace)} onChange={change => {
              setFilledApplication(true)
              set(change)
            }} />
          </details>
          {problem && <p className="form-error" role="alert">{problem}</p>}
          <div className="new-client-actions">
            <button className="calculate-button" type="submit" disabled={vault.busy || !name.trim()}>פתיחת תיק</button>
            <a className="pill secondary-action cancel-link" href="#clients">ביטול</a>
          </div>
        </div>
        {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
      </form>
    </>
  )
}
