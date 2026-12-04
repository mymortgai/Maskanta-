import { useState, type FormEvent } from 'react'
import { CalendarPlus, ChevronDown, ListChecks, Plus, Trash2 } from 'lucide-react'
import { CalculatorDisclosure } from './CalculatorSections'
import { taskIcs } from '../storage/ics'
import { writeFile } from '../storage/exportFile'
import { stageTemplates } from '../storage/workspace'
import type { Vault } from '../storage/useVault'
import { localDate, newId, stageLabels, stages, taskGroup, taskStage, taskStatus, taskStatusLabels, withStatus,
  type Client, type Stage, type Task, type TaskStatus } from '../storage/crm'
import { clientName, crmOf, dayLabel, Locked } from './crmShared'

export function TaskRow({ task, vault, clients, today, showClient = true }: {
  task: Task; vault: Vault; clients: Client[]; today: string; showClient?: boolean
}) {
  const client = showClient ? clientName(clients, task.clientId) : undefined
  const shared = clients.some(item => item.id === task.clientId && item.handoff)
  const late = !task.done && task.due !== undefined && task.due < today
  const status = taskStatus(task)
  const due = task.due
  const [calendarError, setCalendarError] = useState(false)

  async function exportTask(due: string) {
    setCalendarError(false)
    try {
      await writeFile(`task-${due}.ics`, taskIcs({ id: task.id, title: task.title, due }), 'text/calendar')
    } catch {
      setCalendarError(true)
    }
  }
  return (
    <li className={`task-row${task.done ? ' done' : ''}`}>
      <span className="row-main">
        <span>{task.title}</span>
        {(client || task.due) && <small>
          {client}{client && task.due && ' · '}
          {task.due && <span className={late ? 'late' : undefined}>{dayLabel(task.due)}</span>}
        </small>}
      </span>
      <select className="task-status" data-status={status} value={status} disabled={vault.busy}
        aria-label={`סטטוס: ${task.title}`} onChange={event => {
          const next = event.target.value as TaskStatus
          void vault.crm(crm => ({ ...crm, tasks: crm.tasks.map(item => item.id === task.id ? withStatus(item, next) : item) }))
        }}>
        {(Object.keys(taskStatusLabels) as TaskStatus[]).map(key => <option key={key} value={key}>{taskStatusLabels[key]}</option>)}
      </select>
      {!task.done && due && <button type="button" className="icon-button quiet-button"
        aria-label={`ייצוא ליומן: ${task.title}`} title="ייצוא ליומן · 09:00 בתאריך היעד"
        onClick={() => void exportTask(due)}>
        <CalendarPlus size={17} aria-hidden="true" />
      </button>}
      <button className="icon-button quiet-button" disabled={vault.busy} aria-label={`מחיקת המשימה ${task.title}`}
        onClick={() => void vault.crm(crm => ({ ...crm, tasks: crm.tasks.filter(item => item.id !== task.id) }))}>
        <Trash2 size={17} aria-hidden="true" />
      </button>
      {shared && <TaskWork key={task.id} task={task} vault={vault} />}
      {calendarError && <small className="form-error task-export-error" role="alert">ייצוא המשימה ליומן נכשל.</small>}
    </li>
  )
}

function TaskWork({ task, vault }: { task: Task; vault: Vault }) {
  const [step, setStep] = useState('')
  const [outcome, setOutcome] = useState<string>()
  const checklist = task.checklist ?? []

  function update(change: (current: Task) => Task) {
    return vault.crm(crm => ({ ...crm, tasks: crm.tasks.map(item => item.id === task.id ? change(item) : item) }))
  }

  return <details className="overview-disclosure task-work">
    <summary><strong>צעדים ותוצאה{checklist.length > 0 && <> · <bdi>{checklist.filter(item => item.done).length}/{checklist.length}</bdi></>}</strong>
      <ChevronDown size={16} aria-hidden="true" /></summary>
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
  </details>
}

export function AddTask({ vault, clients, clientId }: { vault: Vault; clients: Client[]; clientId?: string }) {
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
    if (await vault.crm(crm => ({ ...crm, tasks: [task, ...crm.tasks] }))) setTitle('')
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

function counts(tasks: Task[]) {
  const open = tasks.filter(task => taskStatus(task) === 'open').length
  const progress = tasks.filter(task => taskStatus(task) === 'progress').length
  const parts = [open && `${open} ${open === 1 ? 'פתוחה' : 'פתוחות'}`, progress && `${progress} בטיפול`].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'ללא'
}

// One stage: its tasks grouped by client, nearest due date first.
function StageTasks({ tasks, vault, clients, today }: { tasks: Task[]; vault: Vault; clients: Client[]; today: string }) {
  const groups = new Map<string, Task[]>()
  for (const task of [...tasks].sort(byDue)) groups.set(task.clientId ?? '', [...groups.get(task.clientId ?? '') ?? [], task])
  if (!tasks.length) return <p className="financing-hint">אין משימות בשלב הזה.</p>
  return <>{[...groups].map(([clientId, items]) => <div className="stage-client" key={clientId}>
    <h3>{clientId ? <a href={`#client/${clientId}`}>{clientName(clients, clientId) ?? 'לקוח'}</a> : 'ללא לקוח'}</h3>
    <ul className="row-list">{items.map(task =>
      <TaskRow key={task.id} task={task} vault={vault} clients={clients} today={today} showClient={false} />)}</ul>
  </div>)}</>
}

export function Tasks({ vault }: { vault: Vault }) {
  const [showDone, setShowDone] = useState(false)
  const crm = crmOf(vault)
  const today = localDate()
  const templates = stageTemplates(vault.data?.workspace)
  if (!crm) return <><h1>משימות</h1><Locked vault={vault} /></>
  const visible = crm.tasks.filter(task => showDone || !task.done)
  const urgent = crm.tasks.filter(task => !task.done && ['overdue', 'today'].includes(taskGroup(task, today))).sort(byDue)
  const sections: [string, string, Task[]][] = [
    ...stages.map(stage => [stage, stageLabels[stage], visible.filter(task => taskStage(task, templates) === stage)] as [string, string, Task[]]),
    ['general', 'כללי', visible.filter(task => !taskStage(task, templates))],
  ]
  return (
    <>
      <h1>משימות</h1>
      <AddTask vault={vault} clients={crm.clients} />
      {urgent.length > 0 && <section className="section">
        <h2 className="late">להיום ובאיחור · <bdi>{urgent.length}</bdi></h2>
        <ul className="row-list panel">{urgent.map(task =>
          <TaskRow key={task.id} task={task} vault={vault} clients={crm.clients} today={today} />)}</ul>
      </section>}
      <section className="section stage-tasks">
        <h2>לפי שלב</h2>
        {sections.filter(([key, , tasks]) => key !== 'general' || tasks.length > 0).map(([key, label, tasks]) =>
          <CalculatorDisclosure key={key} title={label} icon={ListChecks} color="blue" summary={counts(tasks)}>
            <StageTasks tasks={tasks} vault={vault} clients={crm.clients} today={today} />
          </CalculatorDisclosure>)}
      </section>
      {crm.tasks.some(task => task.done) && <section className="section">
        <button className="pill secondary-action" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
          {showDone ? 'הסתרת משימות שבוצעו' : 'הצגת משימות שבוצעו'}
        </button>
      </section>}
      {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
    </>
  )
}
