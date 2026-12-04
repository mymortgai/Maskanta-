import { useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { Vault } from '../storage/useVault'
import { localDate, newId, taskGroup, taskGroupLabels, type Client, type Task, type TaskGroup } from '../storage/crm'
import { clientName, crmOf, dayLabel, Locked } from './crmShared'

export function TaskRow({ task, vault, clients, today, showClient = true }: {
  task: Task; vault: Vault; clients: Client[]; today: string; showClient?: boolean
}) {
  const client = showClient ? clientName(clients, task.clientId) : undefined
  const late = !task.done && task.due !== undefined && task.due < today
  return (
    <li className={`task-row${task.done ? ' done' : ''}`}>
      <label className="task-check">
        <input type="checkbox" checked={task.done} disabled={vault.busy} onChange={() => void vault.crm(crm => ({
          ...crm, tasks: crm.tasks.map(item => item.id === task.id ? { ...item, done: !item.done } : item),
        }))} />
        <span className="row-main">
          <span>{task.title}</span>
          {(client || task.due) && <small>
            {client}{client && task.due && ' · '}
            {task.due && <span className={late ? 'late' : undefined}>{dayLabel(task.due)}</span>}
          </small>}
        </span>
      </label>
      <button className="icon-button quiet-button" disabled={vault.busy} aria-label={`מחיקת המשימה ${task.title}`}
        onClick={() => void vault.crm(crm => ({ ...crm, tasks: crm.tasks.filter(item => item.id !== task.id) }))}>
        <Trash2 size={17} aria-hidden="true" />
      </button>
    </li>
  )
}

export function AddTask({ vault, clients, clientId }: { vault: Vault; clients: Client[]; clientId?: string }) {
  const [title, setTitle] = useState('')
  const [due, setDue] = useState(localDate())
  const [client, setClient] = useState(clientId ?? '')

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim()) return
    const task: Task = { id: newId(), title: title.trim(), done: false, created: Date.now(),
      ...due && { due }, ...(clientId ?? client) && { clientId: clientId ?? client } }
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
        <select value={client} onChange={event => setClient(event.target.value)}>
          <option value="">ללא לקוח</option>
          {clients.filter(item => item.stage !== 'closed').map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>}
      <button className="calculate-button add-task-submit" type="submit" disabled={vault.busy || !title.trim()}>
        <Plus size={18} aria-hidden="true" /> הוספה
      </button>
    </form>
  )
}

const order: TaskGroup[] = ['overdue', 'today', 'week', 'later', 'none']

export function Tasks({ vault }: { vault: Vault }) {
  const [showDone, setShowDone] = useState(false)
  const crm = crmOf(vault)
  const today = localDate()
  return (
    <>
      <h1>משימות</h1>
      {!crm ? <Locked vault={vault} /> : <>
        <AddTask vault={vault} clients={crm.clients} />
        {order.map(group => {
          const tasks = crm.tasks.filter(task => !task.done && taskGroup(task, today) === group)
            .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '') || b.created - a.created)
          return tasks.length > 0 && <section className="section" key={group}>
            <h2 className={group === 'overdue' ? 'late' : undefined}>{taskGroupLabels[group]} · <bdi>{tasks.length}</bdi></h2>
            <ul className="row-list panel">{tasks.map(task =>
              <TaskRow key={task.id} task={task} vault={vault} clients={crm.clients} today={today} />)}</ul>
          </section>
        })}
        {crm.tasks.every(task => task.done) && <p className="panel quiet section">אין משימות פתוחות.</p>}
        {crm.tasks.some(task => task.done) && <section className="section">
          <button className="pill mix-action" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            {showDone ? 'הסתרת משימות שבוצעו' : 'הצגת משימות שבוצעו'}
          </button>
          {showDone && <ul className="row-list panel">{crm.tasks.filter(task => task.done).map(task =>
            <TaskRow key={task.id} task={task} vault={vault} clients={crm.clients} today={today} />)}</ul>}
        </section>}
        {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
      </>}
    </>
  )
}
