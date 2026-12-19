import { Fragment, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, CalendarDays, CalendarPlus, ChevronDown, CircleCheck, ChevronLeft, House, MessageCircle, Phone, Plus, Target, Trash2, UserRound, type LucideIcon } from 'lucide-react'
import type { Vault } from '../storage/useVault'
import {
  addGuarantorDocuments, correctStage, documentChecklist, guarantorDocumentTitles, localDate, logged, meetingTypes, moveStage, stageLabels, stages, newId, whatsappLink,
  type Client, type DocumentItem, type Crm, type Stage,
} from '../storage/crm'
import { crmOf, dayLabel, Locked, money, StageBar } from './crmShared'
import { stageTemplates } from '../storage/workspace'
import { AddTask, TaskRow } from './Tasks'
import { MixesWork, OffersWork } from './Proposals'
import { ClientMessage } from './ClientMessage'
import { DocumentPreview } from './DocumentPreview'
import { CaseDataSummary, CaseSectionEditor } from './CaseData'
import { ClosingSection } from './Closing'
import { FeeCard, FeeOutcome } from './Fees'
import type { CaseSection } from '../calculations/caseSections'
import { applicationSummary } from '../calculations/clientInput'
import { caseStages } from '../calculations/stageProgress'
import { useBankData } from '../storage/BankData'

// The case has two pages: the client (who they are and what happens with them) and the mortgage (the professional work).
const sections = {
  overview: 'סקירה', data: 'נתונים', documents: 'מסמכים', activity: 'פעילות',
  mixes: 'תמהילים', offers: 'הגשה והצעות', closing: 'אישור סופי',
} as const
export type Section = keyof typeof sections
const pages = {
  client: { label: 'הלקוח', icon: UserRound, sections: ['overview', 'data', 'documents', 'activity'] },
  mortgage: { label: 'המשכנתא', icon: House, sections: ['mixes', 'offers', 'closing'] },
} as const satisfies Record<string, { label: string; icon: LucideIcon; sections: readonly Section[] }>
type Page = keyof typeof pages
const pageOf = (section: Section): Page => (pages.mortgage.sections as readonly Section[]).includes(section) ? 'mortgage' : 'client'

export function ClientCase({ vault, id, initialSection = 'overview', dataSection }: {
  vault: Vault; id: string; initialSection?: Section; dataSection?: CaseSection
}) {
  const [section, setSection] = useState<Section>(initialSection)
  // Each page remembers the part last opened on it.
  const [last, setLast] = useState<Record<Page, Section>>(() => ({ client: 'overview', mortgage: 'mixes', [pageOf(initialSection)]: initialSection }))
  const page = pageOf(section)
  const open = (next: Section) => {
    if (next === 'data' && dataSection && client) { window.location.hash = `client/${client.id}/data`; return }
    setSection(next)
    setLast(current => ({ ...current, [pageOf(next)]: next }))
  }
  const [stageDraft, setStageDraft] = useState<Stage>()
  const { limits } = useBankData()
  const changeStageButton = useRef<HTMLButtonElement>(null)
  const crm = crmOf(vault)
  const back = <a className="back" href="#clients"><ArrowRight size={17} aria-hidden="true" /> ללקוחות</a>
  if (!crm) return <>{back}<h1>תיק לקוח</h1><Locked vault={vault} /></>
  const client = crm.clients.find(item => item.id === id)
  if (!client) return <>{back}<h1>תיק לקוח</h1><p className="panel quiet">התיק לא נמצא.</p></>
  const whatsapp = whatsappLink(client.phone)
  const position = stages.indexOf(client.stage)
  const next = stages.at(position + 1)
  // The current stage is done by what the case holds: suggest the next one.
  const ready = Boolean(next) && caseStages(crm, client, limits)[position]?.done

  function closeStageEditor() {
    setStageDraft(undefined)
    changeStageButton.current?.focus()
  }

  async function saveStage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client || !stageDraft || stageDraft === client.stage) return
    if (await vault.crm(current => correctStage(current, client.id, stageDraft))) closeStageEditor()
  }

  // A data category opens on its own, under a slim bar that leads back to the case data.
  if (dataSection) return <>
    <CaseSectionEditor key={`${client.id}:${dataSection}`} vault={vault} client={client} section={dataSection} />
  </>

  return (
    <>
      {back}
      <header className="case-header panel">
        <div className="case-title">
          <div>
            <h1>{client.name}</h1>
            {client.phone && <bdi className="case-phone">{client.phone}</bdi>}
            <p className="case-stage-line">
              <span>שלב <bdi>{position + 1}</bdi> מתוך <bdi>{stages.length}</bdi> · <strong>{stageLabels[client.stage]}</strong></span>
              {client.handoff && <span className="stage-chip">תיק משותף</span>}
            </p>
          </div>
          <div className="case-contact">
            {client.phone && <a className="icon-button" href={`tel:${client.phone.replace(/[^\d+]/g, '')}`} aria-label={`חיוג אל ${client.name}`}><Phone size={20} /></a>}
            {whatsapp && <a className="icon-button" href={whatsapp} target="_blank" rel="noreferrer" aria-label={`וואטסאפ אל ${client.name}`}><MessageCircle size={20} /></a>}
          </div>
        </div>
        <StageBar stage={client.stage} />
        <div className="case-stage">
          <div className="case-stage-actions">
            {next && <button className={`calculate-button case-advance${ready ? ' ready' : ''}`} type="button" disabled={vault.busy || stageDraft !== undefined}
              onClick={() => void vault.crm(current => moveStage(current, client.id, next, undefined, undefined, stageTemplates(vault.data?.workspace)))}>
              מעבר ל{stageLabels[next]} <ChevronLeft size={15} aria-hidden="true" />
            </button>}
            <button className="pill secondary-action" type="button" ref={changeStageButton}
              aria-expanded={stageDraft !== undefined} aria-controls="case-stage-editor" disabled={vault.busy}
              onClick={() => stageDraft === undefined ? setStageDraft(client.stage) : closeStageEditor()}>שינוי שלב</button>
          </div>
        </div>
        {ready && <p className="case-ready"><CircleCheck size={16} aria-hidden="true" />כל מה שנדרש ל{stageLabels[client.stage]} הושלם</p>}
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
      <div className="case-pages rate-mode" role="group" aria-label="דפי התיק">
        {(Object.keys(pages) as Page[]).map(item => {
          const Icon = pages[item].icon
          return <button key={item} type="button" aria-pressed={page === item} onClick={() => open(last[item])}>
            <Icon size={18} aria-hidden="true" />{pages[item].label}
          </button>
        })}
      </div>
      <div className="case-tabs" role="group" aria-label={`חלקי ${pages[page].label}`}>
        {pages[page].sections.map(item => <button key={item} type="button" aria-pressed={section === item} onClick={() => open(item)}>
          {sections[item]}
        </button>)}
      </div>
      {section === 'overview' && <Overview vault={vault} client={client} crm={crm} onOpenTasks={() => open('activity')} />}
      {section === 'data' && (dataSection
        ? <CaseSectionEditor key={`${client.id}:${dataSection}`} vault={vault} client={client} section={dataSection} />
        : <>
          <CaseDataSummary vault={vault} client={client} />
        </>)}
      {section === 'mixes' && <MixesWork vault={vault} client={client} crm={crm} />}
      {section === 'offers' && <OffersWork vault={vault} client={client} crm={crm} />}
      {section === 'closing' && <ClosingSection vault={vault} client={client} proposals={crm.proposals} />}
      {section === 'documents' && <Documents vault={vault} client={client} />}
      {section === 'activity' && <>
        <Schedule vault={vault} client={client} crm={crm} />
        <ClientMessage key={`${client.id}:${client.stage}:${client.name}`} client={client} />
        <Log vault={vault} client={client} />
      </>}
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

  const borrowers = client.borrowers.length
  const financing = applicationSummary(client).financingRatio
  const upcoming = meetings.length + tasks.length

  return (
    <div className="case-section case-overview wide-layout">
      <div className="overview-column">
      <FeeOutcome vault={vault} client={client} />
      <section className={`panel next-step${client.nextStep || client.nextDate ? '' : ' next-step-empty'}`} aria-labelledby="case-next-step">
        {client.nextStep || client.nextDate ? <>
          <h2 id="case-next-step"><Target size={18} aria-hidden="true" />הצעד הבא</h2>
          {client.nextStep && <p className="next-step-label">{client.nextStep}</p>}
          {client.nextDate && <p className={client.nextDate < today ? 'late' : 'quiet-text'}>
            {client.nextDate < today ? 'באיחור · ' : 'יעד · '}{dayLabel(client.nextDate)}
          </p>}
        </> : <h2 id="case-next-step" className="visually-hidden">הצעד הבא</h2>}
        <details className="overview-disclosure" ref={stepEditor}>
          <summary>{client.nextStep || client.nextDate ? <strong>עריכת הצעד</strong> : <>
            <span className="next-step-none"><Target size={18} aria-hidden="true" />אין צעד הבא</span>
            <strong>הגדרת צעד הבא</strong></>}<ChevronDown size={17} aria-hidden="true" /></summary>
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
      <section className="panel case-ahead" aria-labelledby="case-ahead">
        <div className="section-heading">
          <h2 id="case-ahead">מה הלאה{upcoming > 0 && <> · <bdi>{upcoming}</bdi></>}</h2>
          <button type="button" className="pill secondary-action" onClick={onOpenTasks}>{client.handoff ? 'ניהול משימות' : 'כל הפעילות'}</button>
        </div>
        {upcoming === 0 ? <p className="quiet-text">אין פגישות או משימות פתוחות.</p> : <ul className="row-list">
          {meetings.map(item => <li key={item.id} className="row-link case-ahead-meeting">
            <CalendarDays size={17} aria-hidden="true" />
            <span className="row-main"><span>{meetingTypes[item.type]}</span><small><bdi>{dayLabel(item.date)} {item.time}</bdi></small></span>
          </li>)}
          {tasks.map(task => <TaskRow key={task.id} task={task} vault={vault} clients={crm.clients} today={today} showClient={false} compact />)}
        </ul>}
        <a className="back" href={`#calendar/new/${client.id}`}><CalendarPlus size={16} aria-hidden="true" /> קביעת פגישה</a>
      </section>
      </div>
      <div className="overview-column">
      <section className="panel case-overview-facts" aria-labelledby="case-overview-facts">
        <h2 id="case-overview-facts">נתוני העסקה</h2>
        <dl className="case-facts">
          <div><dt>סכום הלוואה</dt><dd><bdi>{money(client.loan) || '—'}</bdi></dd></div>
          <div><dt>מחיר הרכישה</dt><dd><bdi>{money(client.price) || '—'}</bdi></dd></div>
          {financing !== undefined && <div><dt>אחוז מימון</dt><dd><bdi>{financing.toFixed(1)}%</bdi></dd></div>}
          {borrowers > 1 && <div><dt>לווים</dt><dd><bdi>{borrowers}</bdi> לווים</dd></div>}
        </dl>
      </section>
      <FeeCard key={client.fee ? 'saved' : 'new'} vault={vault} client={client} folded />
      <details className="panel overview-disclosure case-notes">
        <summary><span className="case-notes-title"><strong>הערות לתיק</strong>
          {client.notes.trim() && <small className="case-notes-preview">{client.notes.trim().split('\n')[0]}</small>}</span>
          <ChevronDown size={18} aria-hidden="true" /></summary>
        <div className="calc-form">
          <label className="calc-field">הערות<textarea value={notes} maxLength={4000} rows={4} onChange={event => setNotes(event.target.value)} /></label>
          <button className="pill secondary-action" disabled={vault.busy || notes === client.notes}
            onClick={() => void update(vault, client.id, item => ({ ...item, notes, updated: Date.now() }))}>שמירת הערות</button>
        </div>
      </details>
      </div>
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
      <h2 className="case-section-title">משימות</h2>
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
      <h2 className="case-section-title">יומן פעילות</h2>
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
  // The guarantors' documents and those for final approval follow the borrowers', each under its own heading.
  const rank = (item: DocumentItem) => item.stage === 'closing' ? 2 : item.stage === 'guarantor' ? 1 : 0
  const ordered = [...items ?? []].sort((a, b) => rank(a) - rank(b))
  const listed = new Set(items?.map(item => item.title))
  const guarantorMissing = guarantorDocumentTitles(client).filter(title => !listed.has(title)).length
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
        <p className="quiet-text">{'אפשר לסמן שהמסמך התקבל או לצרף PDF עד 10MB. הקבצים נשמרים מוצפנים בדפדפן הזה ונכללים בגיבוי מוצפן.'}</p>
        {!vault.documentAccess && <p className="quiet-text">
          לצירוף ולצפייה ב־PDF יש לבחור קוד של לפחות 12 תווים בהגדרות, תחת גיבוי ואבטחה. <a className="inline-link" href="#settings">להגדרות</a>
        </p>}
        {!items?.some(item => !item.stage) && <button type="button" className="pill secondary-action" disabled={vault.busy}
          onClick={() => void save([...documentChecklist(client), ...items ?? []], 'נפתחה רשימת מסמכים')}>
          יצירת רשימה לפי סוג התעסוקה</button>}
        {guarantorMissing > 0 && <button type="button" className="pill secondary-action" disabled={vault.busy}
          onClick={() => void update(vault, client.id, addGuarantorDocuments)}>
          הוספת מסמכי {client.guarantors?.length === 1 ? 'הערב' : 'הערבים'} ({guarantorMissing})</button>}
        {items && items.length > 0 && <>
          <p className="doc-progress"><strong>התקבלו <bdi>{received}</bdi> מתוך <bdi>{items.length}</bdi></strong></p>
          <div className="stage-bar" role="img" aria-label={`התקבלו ${received} מתוך ${items.length} מסמכים`}>
            {items.map(item => <span key={item.id} className={item.received ? 'done' : undefined} />)}
          </div>
          <ul className="doc-list">{ordered.map((item, index) => <Fragment key={item.id}>
            {item.stage === 'guarantor' && ordered[index - 1]?.stage !== 'guarantor' && <li className="doc-group"><h3>מסמכי ערבים</h3></li>}
            {item.stage === 'closing' && ordered[index - 1]?.stage !== 'closing' && <li className="doc-group"><h3>מסמכים לבנק · אישור סופי</h3></li>}
            <li>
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
            {vault.documentAccess && <div className="document-actions">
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
          </li></Fragment>)}</ul>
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
