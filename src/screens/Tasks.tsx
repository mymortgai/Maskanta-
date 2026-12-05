import { useId, useRef, useState, type FormEvent } from 'react'
import { CalendarPlus, ChevronDown, ClipboardList, EllipsisVertical, ListFilter, Plus, Trash2 } from 'lucide-react'
import { taskIcs } from '../storage/ics'
import { writeFile } from '../storage/exportFile'
import { stageTemplates } from '../storage/workspace'
import type { Vault } from '../storage/useVault'
import { localDate, newId, stageLabels, stages, taskGroup, taskStage, taskStatus, taskStatusLabels, withStatus,
  type Client, type Stage, type Task, type TaskStatus } from '../storage/crm'
import { clientName, crmOf, dayLabel, Locked, StageChip } from './crmShared'

export function TaskRow({ task, vault, clients, today, showClient = true, compact = false, stage }: {
  task: Task; vault: Vault; clients: Client[]; today: string; showClient?: boolean; compact?: boolean; stage?: Stage
}) {
  const client = showClient ? clientName(clients, task.clientId) : undefined
  const shared = clients.some(item => item.id === task.clientId && item.handoff)
  const late = !task.done && task.due !== undefined && task.due < today
  const status = taskStatus(task)
  const due = task.due
  const [calendarError, setCalendarError] = useState(false)
  const [workOpen, setWorkOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const menu = useRef<HTMLDetailsElement>(null)
  const workId = useId()
  const remove = () => vault.crm(crm => ({ ...crm, tasks: crm.tasks.filter(item => item.id !== task.id) }))

  async function exportTask(due: string) {
    setCalendarError(false)
    try {
      await writeFile(`task-${due}.ics`, taskIcs({ id: task.id, title: task.title, due }), 'text/calendar')
    } catch {
      setCalendarError(true)
    }
  }
  return (
    <li className={`task-row${task.done ? ' done' : ''}${compact ? ' task-row-compact' : ''}`}>
      <span className="row-main">
        {compact && shared
          ? <button type="button" className="task-title-button" aria-expanded={workOpen} aria-controls={workId}
              onClick={() => setWorkOpen(!workOpen)}>{task.title}<ChevronDown size={14} aria-hidden="true" /></button>
          : <span>{task.title}</span>}
        {(client || task.due) && <small>
          {client}{compact && shared && ' · תיק משותף'}{client && task.due && ' · '}
          {task.due && <span className={late ? 'late' : undefined}>{dayLabel(task.due)}</span>}
        </small>}
        {stage && <span className="task-row-stage"><StageChip stage={stage} /></span>}
      </span>
      <select className="task-status" data-status={status} value={status} disabled={vault.busy}
        aria-label={`סטטוס: ${task.title}`} onChange={event => {
          const next = event.target.value as TaskStatus
          void vault.crm(crm => ({ ...crm, tasks: crm.tasks.map(item => item.id === task.id ? withStatus(item, next) : item) }))
        }}>
        {(Object.keys(taskStatusLabels) as TaskStatus[]).map(key => <option key={key} value={key}>{taskStatusLabels[key]}</option>)}
      </select>
      {compact ? <details className="task-more" ref={menu} onKeyDown={event => {
        if (event.key === 'Escape' && menu.current?.open) {
          menu.current.open = false
          menu.current.querySelector('summary')?.focus()
        }
      }}>
        <summary className="icon-button quiet-button" aria-label={`פעולות: ${task.title}`}>
          <EllipsisVertical size={18} aria-hidden="true" />
        </summary>
        <div className="task-more-actions panel">
          {!task.done && due && <button type="button" onClick={() => {
            if (menu.current) menu.current.open = false
            void exportTask(due)
          }}>ייצוא ליומן</button>}
          <button type="button" disabled={vault.busy} onClick={() => {
            if (menu.current) menu.current.open = false
            setConfirmDelete(true)
          }}>מחיקת משימה</button>
        </div>
      </details> : <>
        {!task.done && due && <button type="button" className="icon-button quiet-button"
          aria-label={`ייצוא ליומן: ${task.title}`} title="ייצוא ליומן · 09:00 בתאריך היעד"
          onClick={() => void exportTask(due)}>
          <CalendarPlus size={17} aria-hidden="true" />
        </button>}
        <button className="icon-button quiet-button" disabled={vault.busy} aria-label={`מחיקת המשימה ${task.title}`}
          onClick={() => void remove()}>
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </>}
      {confirmDelete && <div className="saved-confirm task-work">
        <p>למחוק את המשימה ״{task.title}״?</p>
        <div className="entry-actions">
          <button type="button" className="pill secondary-action mix-remove" disabled={vault.busy} onClick={() => void remove()}>אישור מחיקה</button>
          <button type="button" className="pill secondary-action" onClick={() => setConfirmDelete(false)}>ביטול</button>
        </div>
      </div>}
      {shared && (compact
        ? <div className="task-work" id={workId} hidden={!workOpen}><TaskWork task={task} vault={vault} inline /></div>
        : <TaskWork key={task.id} task={task} vault={vault} />)}
      {calendarError && <small className="form-error task-export-error" role="alert">ייצוא המשימה ליומן נכשל.</small>}
    </li>
  )
}

function TaskWork({ task, vault, inline = false }: { task: Task; vault: Vault; inline?: boolean }) {
  const [step, setStep] = useState('')
  const [outcome, setOutcome] = useState<string>()
  const checklist = task.checklist ?? []

  function update(change: (current: Task) => Task) {
    return vault.crm(crm => ({ ...crm, tasks: crm.tasks.map(item => item.id === task.id ? change(item) : item) }))
  }

  const fields = (
    <div className="calc-form">
      {checklist.map(item => <div key={item.id} className="task-checklist-row">
        <label className="mix-check">
          <input type="checkbox" checked={item.done} disabled={vault.busy}
            onChange={event => {
              const done = event.target.checked
              void update(current => ({ ...current, checklist: current.checklist?.map(entry => entry.id === item.id ? { ...entry, done } : entry) }))
            }} />
          {item.title}
        </label>
        <button className="icon-button quiet-button" type="button" disabled={vault.busy} aria-label={`הסרת צעד: ${item.title}`}
          onClick={() => void update(current => ({ ...current, checklist: current.checklist?.filter(entry => entry.id !== item.id) }))}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>)}
      {checklist.length < 20 && <form className="calc-form" onSubmit={async event => {
        event.preventDefault()
        const title = step.trim()
        if (title && await update(current => ({ ...current, checklist: [...current.checklist ?? [], { id: newId(), title, done: false }] }))) setStep('')
      }}>
        <label className="calc-field">צעד חדש<input maxLength={160} value={step} onChange={event => setStep(event.target.value)} /></label>
        <button className="pill secondary-action" type="submit" disabled={vault.busy || !step.trim()}>הוספת צעד</button>
      </form>}
      <form className="calc-form" onSubmit={async event => {
        event.preventDefault()
        if (outcome !== undefined && await update(current => ({ ...current, outcome: outcome.trim() }))) setOutcome(undefined)
      }}>
        <label className="calc-field">תוצאה<textarea rows={2} maxLength={1000} value={outcome ?? task.outcome ?? ''}
          onChange={event => setOutcome(event.target.value)} /></label>
        <button className="pill secondary-action" type="submit" disabled={vault.busy || outcome === undefined}>שמירת תוצאה</button>
      </form>
    </div>
  )
  if (inline) return fields
  return <details className="overview-disclosure task-work">
    <summary><strong>צעדים ותוצאה{checklist.length > 0 && <> · <bdi>{checklist.filter(item => item.done).length}/{checklist.length}</bdi></>}</strong>
      <ChevronDown size={16} aria-hidden="true" /></summary>
    {fields}
  </details>
}

export function AddTask({ vault, clients, clientId, onAdded }: { vault: Vault; clients: Client[]; clientId?: string; onAdded?: () => void }) {
  const [title, setTitle] = useState('')
  const [due, setDue] = useState(localDate())
  const [client, setClient] = useState(clientId ?? '')
  const stageOf = (id: string) => clients.find(item => item.id === id)?.stage ?? ''
  const [stage, setStage] = useState<Stage | ''>(() => stageOf(clientId ?? ''))

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim()) return
    const task: Task = { id: newId(), title: title.trim(), done: false, created: Date.now(),
      ...due && { due }, ...(clientId ?? client) && { clientId: clientId ?? client }, ...stage && { stage } }
    if (await vault.crm(crm => ({ ...crm, tasks: [task, ...crm.tasks] }))) {
      setTitle('')
      onAdded?.()
    }
  }

  return (
    <form className="panel add-task" onSubmit={add}>
      <label className="calc-field add-task-title">משימה חדשה
        <input value={title} maxLength={160} onChange={event => setTitle(event.target.value)} required />
      </label>
      <label className="calc-field">תאריך יעד
        <input type="date" value={due} onChange={event => setDue(event.target.value)} />
      </label>
      {!clientId && <label className="calc-field">לקוח
        <select value={client} onChange={event => { setClient(event.target.value); setStage(stageOf(event.target.value)) }}>
          <option value="">ללא לקוח</option>
          {clients.filter(item => item.stage !== 'closed').map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>}
      <label className="calc-field">שלב
        <select value={stage} onChange={event => setStage(event.target.value as Stage | '')}>
          <option value="">כללי</option>
          {stages.map(item => <option key={item} value={item}>{stageLabels[item]}</option>)}
        </select>
      </label>
      <button className="calculate-button add-task-submit" type="submit" disabled={vault.busy || !title.trim()}>
        <Plus size={18} aria-hidden="true" /> הוספה
      </button>
    </form>
  )
}

const byDue = (a: Task, b: Task) => (a.due ?? '\uffff').localeCompare(b.due ?? '\uffff') || b.created - a.created

const views = { urgent: 'להיום ובאיחור', open: 'כל הפתוחות', done: 'בוצעו' } as const
type TaskView = keyof typeof views

export function Tasks({ vault }: { vault: Vault }) {
  const [view, setView] = useState<TaskView>('urgent')
  const [adding, setAdding] = useState(false)
  const [stage, setStage] = useState('')
  const addButton = useRef<HTMLButtonElement>(null)
  const crm = crmOf(vault)
  const today = localDate()
  const templates = stageTemplates(vault.data?.workspace)

  if (!crm) return <><h1>משימות</h1><Locked vault={vault} /></>
  const selectView = (next: TaskView) => { setView(next); setStage('') }
  const visible = crm.tasks.filter(task => {
    if (view === 'done') return task.done
    if (task.done) return false
    const group = taskGroup(task, today)
    return view === 'open' || group === 'overdue' || group === 'today'
  }).sort(byDue)
  const stageKeys = new Set(visible.map(task => taskStage(task, templates) ?? 'general'))
  const effectiveStage = stageKeys.has(stage as Stage | 'general') ? stage : ''
  const filtered = effectiveStage ? visible.filter(task => (taskStage(task, templates) ?? 'general') === effectiveStage) : visible
  const groups = view === 'urgent'
    ? [{ label: 'באיחור', tasks: filtered.filter(task => taskGroup(task, today) === 'overdue') },
      { label: 'היום', tasks: filtered.filter(task => taskGroup(task, today) === 'today') }]
    : [{ label: '', tasks: filtered }]

  return (
    <>
      <div className="title-row tasks-header">
        <h1>משימות</h1>
        <button ref={addButton} type="button" className="calculate-button quick-action tasks-add"
          aria-expanded={adding} aria-controls="tasks-add-form" onClick={() => setAdding(!adding)}>
          {adding ? 'סגירת טופס' : <><Plus size={18} aria-hidden="true" />משימה חדשה</>}
        </button>
      </div>
      <div id="tasks-add-form" hidden={!adding}>
        {adding && <AddTask vault={vault} clients={crm.clients} onAdded={() => {
          selectView('open')
          setAdding(false)
          addButton.current?.focus()
        }} />}
      </div>
      <div className="task-filters" role="group" aria-label="תצוגת משימות">
        {(Object.keys(views) as TaskView[]).map(key => <button key={key} type="button" className="pill"
          aria-pressed={view === key} onClick={() => selectView(key)}>{views[key]}</button>)}
      </div>
      {stageKeys.size > 0 && <label className="task-stage-filter"><span><ListFilter size={16} aria-hidden="true" />סינון לפי שלב</span>
        <select value={effectiveStage} onChange={event => setStage(event.target.value)}>
          <option value="">כל השלבים</option>
          {stages.filter(key => stageKeys.has(key)).map(key => <option key={key} value={key}>{stageLabels[key]}</option>)}
          {stageKeys.has('general') && <option value="general">כללי</option>}
        </select>
      </label>}
      {filtered.length === 0 && <div className="panel task-empty">
        <span className="task-empty-icon"><ClipboardList size={21} aria-hidden="true" /></span>
        <p>{view === 'urgent' ? 'אין משימות להיום או באיחור.'
          : view === 'done' ? 'אין משימות שבוצעו.' : 'אין משימות פתוחות.'}</p>
        {view === 'urgent' && crm.tasks.some(task => !task.done) &&
          <button type="button" className="pill secondary-action" onClick={() => selectView('open')}>הצגת המשימות הפתוחות</button>}
      </div>}
      {groups.filter(group => group.tasks.length > 0).map(group => (
        <section key={group.label} className="task-list-group">
          {group.label && <h2 className={group.label === 'באיחור' ? 'late' : undefined}>{group.label}</h2>}
          <ul className="row-list task-list">{group.tasks.map(task =>
            <TaskRow key={task.id} task={task} vault={vault} clients={crm.clients} today={today} stage={taskStage(task, templates)} compact />)}</ul>
        </section>
      ))}
      {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
    </>
  )
}
