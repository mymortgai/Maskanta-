import { AgendaSwitch } from './Agenda'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { CalendarPlus, ChevronDown, ClipboardList, EllipsisVertical, ListFilter, Pencil, Plus, Trash2 } from 'lucide-react'
import { taskIcs } from '../storage/ics'
import { writeFile } from '../storage/exportFile'
import { stageTemplates } from '../storage/workspace'
import type { Vault } from '../storage/useVault'
import { addDays, localDate, newId, stageLabels, stages, taskActionDate, taskGroup, taskStage, taskStatus, taskStatusLabels, taskWaitingLabels, withStatus,
  type Client, type Stage, type Task, type TaskStatus, type TaskWaiting } from '../storage/crm'
import { clientName, crmOf, dayLabel, Locked, StageChip } from './crmShared'

export function TaskRow({ task, vault, clients, today, showClient = true, compact = false, stage }: {
  task: Task; vault: Vault; clients: Client[]; today: string; showClient?: boolean; compact?: boolean; stage?: Stage
}) {
  const client = showClient ? clientName(clients, task.clientId) : undefined
  const shared = clients.some(item => item.id === task.clientId && item.handoff)
  const late = !task.done && task.due !== undefined && task.due < today
  const status = taskStatus(task)
  const due = taskActionDate(task)
  const [calendarError, setCalendarError] = useState(false)
  const [workOpen, setWorkOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editing, setEditing] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const editButton = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDetailsElement>(null)
  const workId = useId()
  const remove = () => vault.crm(crm => ({ ...crm, tasks: crm.tasks.filter(item => item.id !== task.id) }))

  useEffect(() => {
    if (!menuOpen) return
    function closeOutside(event: PointerEvent) {
      if (menu.current && event.target instanceof Node && !menu.current.contains(event.target)) {
        menu.current.open = false
      }
    }
    document.addEventListener('pointerdown', closeOutside, true)
    return () => document.removeEventListener('pointerdown', closeOutside, true)
  }, [menuOpen])

  function startEditing() {
    if (menu.current) menu.current.open = false
    setConfirmDelete(false)
    setEditing(true)
  }
  function finishEditing() {
    setEditing(false)
    const trigger = menu.current?.querySelector('summary') ?? editButton.current
    trigger?.focus()
  }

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
        {(task.priority === 'urgent' || task.waitingFor) && <span className="task-row-tags">
          {task.priority === 'urgent' && <small className="task-priority">דחופה</small>}
          {task.waitingFor && <small className="task-waiting">ממתין ל{taskWaitingLabels[task.waitingFor]}
            {task.followUp && <> · <span className={!task.done && task.followUp < today ? 'late' : undefined}>מעקב {dayLabel(task.followUp)}</span></>}
          </small>}
        </span>}
        {task.note && <small className="task-note">{task.note}</small>}
        {stage && <span className="task-row-stage"><StageChip stage={stage} /></span>}
      </span>
      <select className="task-status" data-status={status} value={status} disabled={vault.busy}
        aria-label={`סטטוס: ${task.title}`} onChange={event => {
          const next = event.target.value as TaskStatus
          void vault.crm(crm => ({ ...crm, tasks: crm.tasks.map(item => item.id === task.id ? withStatus(item, next) : item) }))
        }}>
        {(Object.keys(taskStatusLabels) as TaskStatus[]).map(key => <option key={key} value={key}>{taskStatusLabels[key]}</option>)}
      </select>
      {compact ? <details className="task-more" ref={menu} onToggle={event => setMenuOpen(event.currentTarget.open)} onKeyDown={event => {
        if (event.key === 'Escape' && menu.current?.open) {
          menu.current.open = false
          menu.current.querySelector('summary')?.focus()
        }
      }}>
        <summary className="icon-button quiet-button" aria-label={`פעולות: ${task.title}`}>
          <EllipsisVertical size={18} aria-hidden="true" />
        </summary>
        <div className="task-more-actions panel">
          <button type="button" disabled={vault.busy} onClick={startEditing}>עריכת משימה</button>
          {!task.done && due && <button type="button" onClick={() => {
            if (menu.current) menu.current.open = false
            void exportTask(due)
          }}>ייצוא ליומן</button>}
          <button type="button" disabled={vault.busy} onClick={() => {
            if (menu.current) menu.current.open = false
            setEditing(false)
            setConfirmDelete(true)
          }}>מחיקת משימה</button>
        </div>
      </details> : <>
        <button type="button" className="icon-button quiet-button" ref={editButton} disabled={vault.busy}
          aria-label={`עריכת משימה: ${task.title}`} onClick={startEditing}><Pencil size={17} aria-hidden="true" /></button>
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
      {editing && <div className="task-work task-edit">
        <TaskForm vault={vault} clients={clients} clientId={showClient ? undefined : task.clientId}
          task={task} onSaved={finishEditing} onCancel={finishEditing} />
      </div>}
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
  return <TaskForm vault={vault} clients={clients} clientId={clientId} onSaved={onAdded} />
}

function TaskForm({ vault, clients, clientId, task, onSaved, onCancel }: {
  vault: Vault; clients: Client[]; clientId?: string; task?: Task; onSaved?: () => void; onCancel?: () => void
}) {
  const titleInput = useRef<HTMLInputElement>(null)
  const editing = Boolean(task)
  useEffect(() => { if (editing) titleInput.current?.focus() }, [editing])
  const [title, setTitle] = useState(task?.title ?? '')
  const today = localDate()
  const tomorrow = addDays(today, 1)
  const [priority, setPriority] = useState<Task['priority'] | ''>(task?.priority ?? '')
  const [note, setNote] = useState(task?.note ?? '')
  const [waitingFor, setWaitingFor] = useState<TaskWaiting | ''>(task?.waitingFor ?? '')
  const [followUp, setFollowUp] = useState(task?.followUp ?? '')
  const [due, setDue] = useState(task ? task.due ?? '' : localDate())
  const [client, setClient] = useState(clientId ?? task?.clientId ?? '')
  const stageOf = (id: string) => clients.find(item => item.id === id)?.stage ?? ''
  const [stage, setStage] = useState<Stage | ''>(() => task ? taskStage(task, stageTemplates(vault.data?.workspace)) ?? '' : stageOf(clientId ?? ''))

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim()) return
    const fields = {
      title: title.trim(), due: due || undefined, clientId: (clientId ?? client) || undefined, stage: stage || undefined,
      priority: priority || undefined, note: note.trim() || undefined, waitingFor: waitingFor || undefined,
      followUp: waitingFor && followUp ? followUp : undefined,
    }
    const saved = await vault.crm(crm => ({
      ...crm,
      tasks: task ? crm.tasks.map(item => item.id === task.id ? { ...item, ...fields } : item)
        : [{ id: newId(), done: false, created: Date.now(), ...fields }, ...crm.tasks],
    }))
    if (!saved) return
    if (!task) {
      setTitle('')
      setPriority('')
      setNote('')
      setWaitingFor('')
      setFollowUp('')
    }
    onSaved?.()
  }

  return (
    <form className="panel add-task" onSubmit={save}>
      <label className="calc-field add-task-title">{task ? 'שם המשימה' : 'משימה חדשה'}
        <input ref={titleInput} value={title} maxLength={160} onChange={event => setTitle(event.target.value)} required />
      </label>
      <div className="task-date-presets" role="group" aria-label="תאריך יעד מהיר">
        {[[today, 'היום'], [tomorrow, 'מחר'], ['', 'ללא יעד']].map(([value, label]) =>
          <button key={label} type="button" className="pill" aria-pressed={due === value}
            onClick={() => setDue(value)}>{label}</button>)}
      </div>
      <label className="calc-field">תאריך יעד
        <input type="date" value={due} onChange={event => setDue(event.target.value)} />
      </label>
      {!clientId && <label className="calc-field">לקוח
        <select value={client} onChange={event => { setClient(event.target.value); setStage(stageOf(event.target.value)) }}>
          <option value="">ללא לקוח</option>
          {clients.filter(item => item.stage !== 'closed' || item.id === task?.clientId).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>}
      <label className="calc-field">שלב
        <select value={stage} onChange={event => setStage(event.target.value as Stage | '')}>
          <option value="">כללי</option>
          {stages.map(item => <option key={item} value={item}>{stageLabels[item]}</option>)}
        </select>
      </label>
      <details className="task-extra-fields" open={Boolean(task?.priority || task?.note || task?.waitingFor)}>
        <summary>פרטים נוספים</summary>
        <div className="task-extra-grid">
          <label className="calc-field">עדיפות
            <select value={priority} onChange={event => setPriority(event.target.value === 'urgent' ? 'urgent' : '')}>
              <option value="">רגילה</option><option value="urgent">דחופה</option>
            </select>
          </label>
          <label className="calc-field">ממתין ל…
            <select value={waitingFor} onChange={event => {
              const value = event.target.value as TaskWaiting | ''
              setWaitingFor(value)
              if (!value) setFollowUp('')
            }}>
              <option value="">ללא המתנה</option>
              {Object.entries(taskWaitingLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          {waitingFor && <label className="calc-field add-task-title">תאריך מעקב
            <input type="date" value={followUp} onChange={event => setFollowUp(event.target.value)} />
          </label>}
          <label className="calc-field add-task-title">הערה קצרה
            <textarea rows={2} maxLength={300} value={note} onChange={event => setNote(event.target.value)} />
          </label>
        </div>
      </details>
      <button className="calculate-button add-task-submit" type="submit" disabled={vault.busy || !title.trim()}>
        {task ? 'שמירת משימה' : <><Plus size={18} aria-hidden="true" /> הוספה</>}
      </button>
      {onCancel && <button type="button" className="pill secondary-action" disabled={vault.busy} onClick={onCancel}>ביטול עריכה</button>}
    </form>
  )
}

const byDue = (a: Task, b: Task) => (taskActionDate(a) ?? '\uffff').localeCompare(taskActionDate(b) ?? '\uffff') ||
  Number(b.priority === 'urgent') - Number(a.priority === 'urgent') || b.created - a.created

function stageSummary(tasks: Task[]) {
  const progress = tasks.filter(task => taskStatus(task) === 'progress').length
  const open = tasks.length - progress
  return [open && `${open} ${open === 1 ? 'פתוחה' : 'פתוחות'}`, progress && `${progress} בטיפול`].filter(Boolean).join(' · ')
}

// Open tasks grouped by case stage, then by client. Only stages that have tasks are shown.
function StageGroups({ tasks, vault, clients, today, templates }: {
  tasks: Task[]; vault: Vault; clients: Client[]; today: string; templates: ReturnType<typeof stageTemplates>
}) {
  const sections = [...stages, 'general' as const]
    .map(key => ({ key, label: key === 'general' ? 'כללי' : stageLabels[key],
      tasks: tasks.filter(task => (taskStage(task, templates) ?? 'general') === key) }))
    .filter(section => section.tasks.length > 0)
  return <>{sections.map(section => {
    const byClient = new Map<string, Task[]>()
    for (const task of section.tasks) byClient.set(task.clientId ?? '', [...byClient.get(task.clientId ?? '') ?? [], task])
    return <details key={section.key} className="panel task-stage-group" open>
      <summary>
        <strong>{section.label}</strong>
        <span className="task-stage-count">{stageSummary(section.tasks)}</span>
        <ChevronDown className="calculator-chevron" size={18} aria-hidden="true" />
      </summary>
      {[...byClient].map(([clientId, items]) => <div className="task-stage-client" key={clientId}>
        <h3>{clientId ? <a href={`#client/${clientId}`}>{clientName(clients, clientId) ?? 'לקוח'}</a> : 'ללא לקוח'}</h3>
        <ul className="row-list task-list">{items.map(task =>
          <TaskRow key={task.id} task={task} vault={vault} clients={clients} today={today} showClient={false} compact />)}</ul>
      </div>)}
    </details>
  })}</>
}

const views = { urgent: 'להיום ובאיחור', open: 'כל הפתוחות', stage: 'לפי שלב', done: 'בוצעו' } as const
type TaskView = keyof typeof views

export function Tasks({ vault, adding: startAdding = false }: { vault: Vault; adding?: boolean }) {
  const [view, setView] = useState<TaskView>('urgent')
  const [adding, setAdding] = useState(startAdding)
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
    return view === 'open' || view === 'stage' || group === 'overdue' || group === 'today'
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
      <AgendaSwitch active="tasks" />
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
      {view !== 'stage' && stageKeys.size > 0 && <label className="task-stage-filter"><span><ListFilter size={16} aria-hidden="true" />סינון לפי שלב</span>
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
      {view === 'stage' && <StageGroups tasks={visible} vault={vault} clients={crm.clients} today={today} templates={templates} />}
      {view !== 'stage' && <div className={`task-board wide-layout${groups.filter(group => group.tasks.length > 0).length > 1 ? ' columns' : ''}`}>
      {groups.filter(group => group.tasks.length > 0).map(group => (
        <section key={group.label} className="task-list-group">
          {group.label && <h2 className={group.label === 'באיחור' ? 'late' : undefined}>{group.label}</h2>}
          <ul className="row-list task-list">{group.tasks.map(task =>
            <TaskRow key={task.id} task={task} vault={vault} clients={crm.clients} today={today} stage={taskStage(task, templates)} compact />)}</ul>
        </section>
      ))}
      </div>}
      {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
    </>
  )
}
