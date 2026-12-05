import { useRef, useState, type FormEvent } from 'react'
import { ArrowRight, CalendarDays, CalendarPlus, ChevronDown, ChevronLeft, ClipboardList, FileText, History, House, LayoutGrid, ListChecks, MessageCircle, Phone, Plus, Target, Trash2, UserRound } from 'lucide-react'
import type { Vault } from '../storage/useVault'
import type { Entry } from '../storage/cases'
import { calculators } from '../catalog'
import {
  correctStage, documentChecklist, employmentLabels, localDate, logged, maritalStatusLabels, maxBorrowers, meetingTypes, moveStage, serviceTypeLabels, stageLabels, stages, newId, whatsappLink, yearsSince,
  type Application, type Borrower, type Client, type DocumentItem, type Crm, type Employment, type Stage,
} from '../storage/crm'
import { crmOf, dayLabel, Locked, money, StageBar, StageChip } from './crmShared'
import { stageTemplates } from '../storage/workspace'
import { AddTask, TaskRow } from './Tasks'
import { Proposals } from './Proposals'
import { ClientMessage } from './ClientMessage'
import { native } from '../storage/device'
import { DocumentPreview } from './DocumentPreview'
import { ApplicationTotals, BorrowerApplicationFields, caseAmountInput } from './ApplicationFields'

const sections = { overview: 'סקירה', data: 'נתונים', work: 'תמהילים והצעות', documents: 'מסמכים', schedule: 'פגישות ומשימות', log: 'יומן פעילות' } as const
type Section = keyof typeof sections
const sectionIcons = { overview: LayoutGrid, data: ClipboardList, work: ListChecks, documents: FileText, schedule: CalendarDays, log: History }

export function ClientCase({ vault, id, openEntry, initialSection = 'overview' }: { vault: Vault; id: string; openEntry: (entry: Entry) => void; initialSection?: Section }) {
  const [section, setSection] = useState<Section>(initialSection)
  const [stageDraft, setStageDraft] = useState<Stage>()
  const changeStageButton = useRef<HTMLButtonElement>(null)
  const crm = crmOf(vault)
  const back = <a className="back" href="#clients"><ArrowRight size={17} aria-hidden="true" /> ללקוחות</a>
  if (!crm) return <>{back}<h1>תיק לקוח</h1><Locked vault={vault} /></>
  const client = crm.clients.find(item => item.id === id)
  if (!client) return <>{back}<h1>תיק לקוח</h1><p className="panel quiet">התיק לא נמצא.</p></>
  const whatsapp = whatsappLink(client.phone)
  const position = stages.indexOf(client.stage)
  const next = stages.at(position + 1)

  function closeStageEditor() {
    setStageDraft(undefined)
    changeStageButton.current?.focus()
  }

  async function saveStage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client || !stageDraft || stageDraft === client.stage) return
    if (await vault.crm(current => correctStage(current, client.id, stageDraft))) closeStageEditor()
  }

  return (
    <>
      {back}
      <header className="case-header panel">
        <div className="case-title">
          <div>
            <h1>{client.name}</h1>
            {client.phone && <bdi className="case-phone">{client.phone}</bdi>}
          </div>
          <div className="case-contact">
            {client.phone && <a className="icon-button" href={`tel:${client.phone.replace(/[^\d+]/g, '')}`} aria-label={`חיוג אל ${client.name}`}><Phone size={20} /></a>}
            {whatsapp && <a className="icon-button" href={whatsapp} target="_blank" rel="noreferrer" aria-label={`וואטסאפ אל ${client.name}`}><MessageCircle size={20} /></a>}
          </div>
        </div>
        <StageBar stage={client.stage} />
        <div className="case-stage">
          <StageChip stage={client.stage} />
          {client.handoff && <span className="stage-chip">תיק משותף</span>}
          <span className="financing-hint">שלב <bdi>{position + 1}</bdi> מתוך <bdi>{stages.length}</bdi></span>
          <div className="case-stage-actions">
            {next && <button className="calculate-button case-advance" type="button" disabled={vault.busy || stageDraft !== undefined}
              onClick={() => void vault.crm(current => moveStage(current, client.id, next, undefined, undefined, stageTemplates(vault.data?.workspace)))}>
              מעבר ל{stageLabels[next]} <ChevronLeft size={15} aria-hidden="true" />
            </button>}
            <button className="pill secondary-action" type="button" ref={changeStageButton}
              aria-expanded={stageDraft !== undefined} aria-controls="case-stage-editor" disabled={vault.busy}
              onClick={() => stageDraft === undefined ? setStageDraft(client.stage) : closeStageEditor()}>שינוי שלב</button>
          </div>
        </div>
        <div id="case-stage-editor" hidden={stageDraft === undefined}>
          {stageDraft !== undefined && <form className="calc-form case-stage-editor" onSubmit={saveStage}>
            <label className="calc-field">בחר שלב בתיק
              <select value={stageDraft} onChange={event => setStageDraft(event.target.value as Stage)}>
                {stages.map((stage, index) => <option key={stage} value={stage}>{index + 1}. {stageLabels[stage]}</option>)}
              </select>
            </label>
            <p className="financing-hint">שינוי השלב שומר את ההצעות, המסמכים והמשימות הקיימים.</p>
            <div className="entry-actions">
              <button className="calculate-button" type="submit" disabled={vault.busy || stageDraft === client.stage}>שמירת שלב</button>
              <button className="pill secondary-action" type="button" onClick={closeStageEditor}>ביטול</button>
            </div>
          </form>}
        </div>
      </header>
      <div className="case-sections" role="group" aria-label="חלקי התיק">
        {(Object.keys(sections) as Section[]).map(item => {
          const Icon = sectionIcons[item]
          return <button key={item} type="button" aria-pressed={section === item} onClick={() => setSection(item)}>
            <Icon size={17} aria-hidden="true" />
            <span>{sections[item]}</span>
          </button>
        })}
      </div>
      {section === 'overview' && <Overview vault={vault} client={client} crm={crm} onOpenTasks={() => setSection('schedule')} />}
      {section === 'data' && <Details key={client.id} vault={vault} client={client} />}
      {section === 'work' && <><Proposals vault={vault} client={client} crm={crm} /><Work client={client} entries={vault.data?.entries ?? []} openEntry={openEntry} /></>}
      {section === 'documents' && <Documents vault={vault} client={client} />}
      {section === 'schedule' && <Schedule vault={vault} client={client} crm={crm} />}
      {section === 'log' && <Log vault={vault} client={client} />}
      {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
    </>
  )
}

function update(vault: Vault, id: string, change: (client: Client) => Client) {
  return vault.crm(crm => ({ ...crm, clients: crm.clients.map(item => item.id === id ? change(item) : item) }))
}

function Overview({ vault, client, crm, onOpenTasks }: { vault: Vault; client: Client; crm: Crm; onOpenTasks: () => void }) {
  const stepEditor = useRef<HTMLDetailsElement>(null)
  const [step, setStep] = useState(client.nextStep)
  const [date, setDate] = useState(client.nextDate ?? '')
  const [notes, setNotes] = useState(client.notes)
  const today = localDate()
  const tasks = crm.tasks.filter(task => task.clientId === client.id && !task.done)
  const meetings = crm.meetings.filter(item => item.clientId === client.id && item.date >= today)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))

  async function saveStep(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (await update(vault, client.id, item => logged({ ...item, nextStep: step.trim(), nextDate: date || undefined },
      step.trim() ? `צעד הבא: ${step.trim()}` : 'הצעד הבא נוקה'))) {
      if (stepEditor.current) {
        stepEditor.current.open = false
        stepEditor.current.querySelector('summary')?.focus()
      }
    }
  }

  return (
    <div className="case-section case-overview">
      <section className="panel next-step" aria-labelledby="case-next-step">
        <h2 id="case-next-step"><Target size={18} aria-hidden="true" />הצעד הבא</h2>
        {client.nextStep && <p className="next-step-label">{client.nextStep}</p>}
        {client.nextDate && <p className={client.nextDate < today ? 'late' : 'quiet-text'}>
          {client.nextDate < today ? 'באיחור · ' : 'יעד · '}{dayLabel(client.nextDate)}
        </p>}
        <details className="overview-disclosure" ref={stepEditor}>
          <summary><strong>{client.nextStep ? 'עריכת הצעד' : 'הגדרת צעד הבא'}</strong><ChevronDown size={17} aria-hidden="true" /></summary>
          <form className="calc-form" onSubmit={saveStep}>
            <div className="mix-fields">
              <label className="calc-field">מה עושים<input value={step} maxLength={160} onChange={event => setStep(event.target.value)} /></label>
              <label className="calc-field">עד מתי<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
            </div>
            <button className="calculate-button" type="submit"
              disabled={vault.busy || (step.trim() === client.nextStep && (date || undefined) === client.nextDate)}>שמירת הצעד</button>
          </form>
        </details>
      </section>
      {client.handoff && <details className="panel overview-disclosure">
        <summary><strong>פרטי העברת התיק</strong><ChevronDown size={18} aria-hidden="true" /></summary>
        <p>שלב בקבלה · {stageLabels[client.handoff.receivedStage]}</p>
        {client.handoff.context && <p className="handoff-context">{client.handoff.context}</p>}
        <p>שכר טרחה מוסכם · {client.handoff.feeAgreement || 'טרם סוכם'}</p>
      </details>}
      <section className="panel case-overview-facts" aria-labelledby="case-overview-facts">
        <h2 id="case-overview-facts">נתוני העסקה</h2>
        <dl className="case-facts">
          <div><dt>סכום הלוואה</dt><dd><bdi>{money(client.loan) || '—'}</bdi></dd></div>
          <div><dt>מחיר הרכישה</dt><dd><bdi>{money(client.price) || '—'}</bdi></dd></div>
          <div><dt>לווים</dt><dd>{client.borrowers.map(item => item.name || 'ללא שם').join(', ')}</dd></div>
        </dl>
      </section>
      <section className="panel">
        <h2>פגישות קרובות</h2>
        {meetings.length === 0 ? <p className="quiet-text">אין פגישות מתוכננות.</p> :
          <ul className="row-list">{meetings.map(item => <li key={item.id} className="row-link">
            <bdi className="row-time">{dayLabel(item.date)} {item.time}</bdi><span>{meetingTypes[item.type]}</span>
          </li>)}</ul>}
        <a className="back" href={`#calendar/new/${client.id}`}><CalendarPlus size={16} aria-hidden="true" /> קביעת פגישה</a>
      </section>
      <section className="panel">
        <div className="section-heading">
          <h2>{client.handoff ? 'באחריותי' : 'משימות פתוחות'} · <bdi>{tasks.length}</bdi></h2>
          {client.handoff && <button type="button" className="pill secondary-action" onClick={onOpenTasks}>ניהול משימות</button>}
        </div>
        {tasks.length === 0 ? <p className="quiet-text">אין משימות פתוחות.</p> :
          <ul className="row-list">{tasks.map(task => <TaskRow key={task.id} task={task} vault={vault} clients={crm.clients} today={today} showClient={false} />)}</ul>}
      </section>
      <ClientMessage key={`${client.id}:${client.stage}:${client.name}`} client={client} />
      <details className="panel overview-disclosure">
        <summary><strong>הערות לתיק</strong><ChevronDown size={18} aria-hidden="true" /></summary>
        <div className="calc-form">
          <label className="calc-field">הערות<textarea value={notes} maxLength={4000} rows={4} onChange={event => setNotes(event.target.value)} /></label>
          <button className="pill secondary-action" disabled={vault.busy || notes === client.notes}
            onClick={() => void update(vault, client.id, item => ({ ...item, notes, updated: Date.now() }))}>שמירת הערות</button>
        </div>
      </details>
    </div>
  )
}

const emptyBorrower: Borrower = { name: '', income: '', employment: 'salaried', commitments: '' }

function Details({ vault, client }: { vault: Vault; client: Client }) {
  const [form, setForm] = useState(client)
  const [borrowerKeys, setBorrowerKeys] = useState(() => client.borrowers.map(() => newId()))
  const [problem, setProblem] = useState('')
  const [removing, setRemoving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [dirty, setDirty] = useState(false)
  const set = (change: Partial<Client>) => { setSaved(false); setDirty(true); setProblem(''); setForm({ ...form, ...change }) }
  const setBorrower = (index: number, change: Partial<Borrower>) =>
    set({ borrowers: form.borrowers.map((item, position) => position === index ? { ...item, ...change } : item) })
  const setApplication = (change: Partial<Application>) => set({ application: { ...form.application, ...change } })
  const amount = caseAmountInput
  const application = form.application ?? {}
  const grouped = (value: string) => value && Number(value).toLocaleString('en-US')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.name.trim()) return
    const invalidIdentity = form.borrowers.findIndex(borrower => borrower.identityNumber && !/^\d{9}$/.test(borrower.identityNumber))
    if (invalidIdentity !== -1) {
      setProblem(`מספר תעודת הזהות של לווה ${invalidIdentity + 1} צריך לכלול 9 ספרות.`)
      return
    }
    const { phone, price, recognizedValue, loan, borrowers, application, handoff } = form
    if (await update(vault, client.id, item => logged({
      ...item, name: form.name.trim(), phone, price, recognizedValue, loan, borrowers, application, handoff,
    }, 'הנתונים עודכנו'))) { setSaved(true); setDirty(false) }
  }

  async function remove() {
    if (await vault.crm(crm => ({
      clients: crm.clients.filter(item => item.id !== client.id),
      meetings: crm.meetings.filter(item => item.clientId !== client.id),
      tasks: crm.tasks.filter(item => item.clientId !== client.id),
      proposals: crm.proposals.filter(item => item.clientId !== client.id),
    }))) window.location.hash = 'clients'
  }

  return (
    <form className="case-section" onSubmit={save}>
      <section className="panel calc-form case-details-card" aria-labelledby="case-contact-deal">
        <h2 id="case-contact-deal">פרטי קשר ועסקה</h2>
        <div className="case-detail-group" role="group" aria-labelledby="case-contact-fields">
          <h3 id="case-contact-fields"><UserRound size={17} aria-hidden="true" />פרטי קשר</h3>
          <div className="case-detail-fields">
            <label className="calc-field">שם<input value={form.name} maxLength={80} required onChange={event => set({ name: event.target.value })} /></label>
            <label className="calc-field">טלפון<input type="tel" value={form.phone} maxLength={30} onChange={event => set({ phone: event.target.value })} /></label>
          </div>
        </div>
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
      <details className="panel overview-disclosure">
        <summary><strong>מטרת ההלוואה ופרטי הנכס</strong><ChevronDown size={16} aria-hidden="true" /></summary>
        <div className="mix-fields">
          {([['purpose', 'מטרת ההלוואה', 100], ['dealType', 'סוג עסקה', 100],
            ['propertyLocation', 'מיקום הנכס', 160]] as const).map(([key, label, maxLength]) =>
            <label className="calc-field" key={key}>{label}
              <input value={application[key] ?? ''} maxLength={maxLength}
                onChange={event => setApplication({ [key]: event.target.value })} />
            </label>)}
          <label className="calc-field">הון עצמי זמין (₪)
            <input value={grouped(application.equity ?? '')} inputMode="numeric"
              onChange={event => setApplication({ equity: amount(event.target.value) })} />
          </label>
        </div>
      </details>
      {form.handoff && <section className="panel calc-form">
        <h2>פרטי העברת התיק</h2>
        <label className="calc-field">מה כבר נעשה
          <textarea rows={3} value={form.handoff.context} maxLength={1000}
            onChange={event => form.handoff && set({ handoff: { ...form.handoff, context: event.target.value } })} />
        </label>
        <label className="calc-field">שכר טרחה מוסכם
          <input value={form.handoff.feeAgreement} maxLength={160}
            onChange={event => form.handoff && set({ handoff: { ...form.handoff, feeAgreement: event.target.value } })} />
        </label>
      </section>}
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
            <label className="calc-field">הכנסה נטו לחודש (₪)<input inputMode="numeric" disabled={borrower.usePayslipAverage} value={grouped(borrower.income)} onChange={event => setBorrower(index, { income: amount(event.target.value) })} /></label>
            <label className="calc-field">התחייבויות לחודש (₪)<input inputMode="numeric" value={grouped(borrower.commitments)} onChange={event => setBorrower(index, { commitments: amount(event.target.value) })} /></label>
          </div>
          <BorrowerApplicationFields borrower={borrower} canEditIdentity={native || vault.documentAccess}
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
      {problem && <p role="alert" className="form-error">{problem}</p>}
      {vault.error && <p role="alert" className="form-error">{vault.error}</p>}
      <button className="calculate-button" type="submit" disabled={vault.busy || !form.name.trim()}>שמירת נתונים</button>
      {saved && <p role="status" className="financing-hint">הנתונים נשמרו.</p>}
      {dirty ? <p className="financing-hint">שמור את השינויים כדי להפיק מהם את סיכום הבקשה.</p>
        : <a className="back application-report-link" href={`#client/${client.id}/application-report`}>
          <FileText size={18} aria-hidden="true" />סיכום בקשה (PDF)
        </a>}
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
    </form>
  )
}

function Work({ client, entries, openEntry }: { client: Client; entries: Entry[]; openEntry: (entry: Entry) => void }) {
  const linked = entries.filter(entry => entry.clientId === client.id)
  return (
    <div className="case-section">
      <section className="panel">
        <h2>חישובים ששויכו לתיק</h2>
        {linked.length === 0 ? <p className="quiet-text">בשמירת חישוב ממסך הכלים אפשר לשייך אותו ללקוח.</p> :
          <ul className="row-list">{linked.map(entry => (
            <li key={entry.id}>
              <button className="row-link row-button" onClick={() => openEntry(entry)}>
                <span className="row-main"><strong>{entry.title}</strong>
                  <small>{entry.data.kind === 'mix' ? 'תמהיל' : calculators.find(item => item.id === (entry.data.kind === 'calculator' ? entry.data.calculator : ''))?.name}</small>
                </span>
                <ChevronLeft size={17} aria-hidden="true" />
              </button>
            </li>
          ))}</ul>}
      </section>
      <section className="panel">
        <h2>פתיחת מחשבון לתיק</h2>
        <p className="quiet-text">הסכומים וההכנסות מהתיק ימולאו מראש, והשמירה תיכנס לתיק.</p>
        <ul className="case-tools">{calculators.map(item => (
          <li key={item.id}><a href={`#client/${client.id}/calculator/${item.id}`}>
            <span className={`icon-tile ${item.color}`}><item.icon size={17} aria-hidden="true" /></span>{item.name}
          </a></li>
        ))}</ul>
      </section>
    </div>
  )
}

function Schedule({ vault, client, crm }: { vault: Vault; client: Client; crm: Crm }) {
  const today = localDate()
  const meetings = crm.meetings.filter(item => item.clientId === client.id).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
  const tasks = crm.tasks.filter(task => task.clientId === client.id).sort((a, b) => Number(a.done) - Number(b.done))
  return (
    <div className="case-section">
      <section className="panel">
        <div className="section-heading"><h2>פגישות</h2>
          <a href={`#calendar/new/${client.id}`}><CalendarPlus size={15} aria-hidden="true" /> פגישה חדשה</a></div>
        {meetings.length === 0 ? <p className="quiet-text">אין פגישות.</p> :
          <ul className="row-list">{meetings.map(item => <li key={item.id} className="row-link meeting-history">
            <bdi className="row-time">{dayLabel(item.date)} {item.time}</bdi>
            <span className="row-main"><span>{meetingTypes[item.type]}</span>{item.summary && <small>{item.summary}</small>}</span>
          </li>)}</ul>}
      </section>
      <AddTask vault={vault} clients={crm.clients} clientId={client.id} />
      {tasks.length > 0 && <ul className="row-list panel">{tasks.map(task =>
        <TaskRow key={task.id} task={task} vault={vault} clients={crm.clients} today={today} showClient={false} />)}</ul>}
    </div>
  )
}

function Log({ vault, client }: { vault: Vault; client: Client }) {
  const [note, setNote] = useState('')
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (note.trim() && await update(vault, client.id, item => logged(item, note.trim()))) setNote('')
  }
  return (
    <div className="case-section">
      <form className="panel calc-form" onSubmit={add}>
        <label className="calc-field">רישום ביומן<textarea rows={2} maxLength={500} value={note} onChange={event => setNote(event.target.value)} /></label>
        <button className="pill secondary-action" type="submit" disabled={vault.busy || !note.trim()}>הוספה</button>
      </form>
      <ol className="activity panel">{client.log.map((item, index) => (
        <li key={`${item.at}-${index}`}>
          <time dateTime={new Date(item.at).toISOString()}>
            {new Date(item.at).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit', hour: '2-digit', minute: '2-digit' })}
          </time>
          <span>{item.text}</span>
        </li>
      ))}</ol>
    </div>
  )
}


function Documents({ vault, client }: { vault: Vault; client: Client }) {
  const [title, setTitle] = useState('')
  const [preview, setPreview] = useState<{ id: string; bytes: Uint8Array<ArrayBuffer> }>()
  const [removing, setRemoving] = useState<string>()
  const [replacing, setReplacing] = useState<string>()
  const items = client.documents
  const received = items?.filter(item => item.received).length ?? 0
  const save = (documents: DocumentItem[], note?: string) => update(vault, client.id, item => {
    const next = { ...item, documents, updated: Date.now() }
    return note ? logged(next, note) : next
  })

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim() || (items?.length ?? 0) >= 60) return
    void save([...items ?? [], { id: newId(), title: title.trim(), received: false }]).then(done => done && setTitle(''))
  }

  return (
    <div className="case-section">
      <section className="panel">
        <h2>מסמכים מהלקוח</h2>
        <p className="quiet-text">{native ? 'אפשר לסמן שהמסמך התקבל. צירוף PDF זמין בגרסת האתר.'
          : 'אפשר לסמן שהמסמך התקבל או לצרף PDF עד 10MB. הקבצים נשמרים מוצפנים בדפדפן הזה ונכללים בגיבוי מוצפן.'}</p>
        {!native && !vault.documentAccess && <p className="quiet-text">
          לצירוף ולצפייה ב־PDF יש לבחור קוד של לפחות 12 תווים בהגדרות, תחת גיבוי ואבטחה. <a className="inline-link" href="#settings">להגדרות</a>
        </p>}
        {!items ? <button type="button" className="pill secondary-action" disabled={vault.busy} onClick={() => void save(documentChecklist(client), 'נפתחה רשימת מסמכים')}>
          יצירת רשימה לפי סוג התעסוקה</button> : <>
          <p className="doc-progress"><strong>התקבלו <bdi>{received}</bdi> מתוך <bdi>{items.length}</bdi></strong></p>
          <div className="stage-bar" role="img" aria-label={`התקבלו ${received} מתוך ${items.length} מסמכים`}>
            {items.map(item => <span key={item.id} className={item.received ? 'done' : undefined} />)}
          </div>
          <ul className="doc-list">{items.map(item => <li key={item.id}>
            <label className="mix-check">
              <input type="checkbox" checked={item.received} disabled={vault.busy || Boolean(item.file)} onChange={event => void save(
                items.map(doc => doc.id === item.id ? { ...doc, received: event.target.checked, at: event.target.checked ? Date.now() : undefined } : doc),
                event.target.checked ? `התקבל מסמך: ${item.title}` : undefined)} />
              <span>{item.title}{item.received && item.at && <small> · {new Date(item.at).toLocaleDateString('he-IL')}</small>}</span>
            </label>
            <button type="button" className="icon-button quiet-button" aria-label={`הסרת ${item.title}`} disabled={vault.busy}
              onClick={() => item.file ? setRemoving(item.id) : void save(items.filter(doc => doc.id !== item.id))}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
            {!native && vault.documentAccess && <div className="document-actions">
              {item.file && <button type="button" className="pill secondary-action" disabled={vault.busy}
                onClick={async () => {
                  const file = item.file
                  if (!file) return
                  const bytes = await vault.readFile(file.id)
                  if (bytes) setPreview({ id: file.id, bytes })
                }}>צפייה ב־PDF</button>}
              {item.file && replacing !== item.id
                ? <button type="button" className="pill secondary-action" disabled={vault.busy}
                    onClick={() => setReplacing(item.id)}>החלפת PDF</button>
                : <label className="pill secondary-action file-pick">
                  {item.file ? 'בחירת PDF חלופי' : 'צירוף PDF'}
                  <input type="file" accept="application/pdf,.pdf" className="visually-hidden" disabled={vault.busy}
                    onChange={event => {
                      const selected = event.target.files?.[0]
                      event.target.value = ''
                      if (!selected) return
                      setPreview(undefined)
                      void vault.attachDocument(client.id, item.id, selected).then(saved => { if (saved) setReplacing(undefined) })
                    }} />
                </label>}
            </div>}
            {removing === item.id && <div className="saved-confirm document-actions">
              <p>להסיר את המסמך ואת קובץ ה־PDF מהתיק?</p>
              <button type="button" className="pill secondary-action" disabled={vault.busy}
                onClick={async () => {
                  if (await save(items.filter(doc => doc.id !== item.id), 'הוסר מסמך מהתיק')) {
                    setRemoving(undefined)
                    setPreview(undefined)
                  }
                }}>אישור הסרה</button>
              <button type="button" className="pill secondary-action" onClick={() => setRemoving(undefined)}>ביטול</button>
            </div>}
          </li>)}</ul>
        </>}
        <form className="inline-add" onSubmit={add}>
          <label className="calc-field">מסמך נוסף<input value={title} maxLength={120} onChange={event => setTitle(event.target.value)} /></label>
          <button className="pill secondary-action" type="submit" disabled={vault.busy || !title.trim()}><Plus size={16} aria-hidden="true" />הוספה</button>
        </form>
      </section>
      {preview && items?.some(item => item.file?.id === preview.id) && <DocumentPreview key={preview.id} bytes={preview.bytes} onClose={() => setPreview(undefined)} />}
    </div>
  )
}
