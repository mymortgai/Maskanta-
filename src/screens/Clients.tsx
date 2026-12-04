import { useState, type FormEvent } from 'react'
import { Search, UserPlus } from 'lucide-react'
import type { Vault } from '../storage/useVault'
import { attention, blankClient, localDate, sortClients, stageLabels, stages, type Stage } from '../storage/crm'
import { crmOf, dayLabel, Locked, money, StageChip } from './crmShared'

type Status = 'open' | 'closed' | 'all'
const statusLabels: Record<Status, string> = { open: 'פתוחים', closed: 'סגורים', all: 'הכול' }

export function Clients({ vault, adding, stage: initialStage }: { vault: Vault; adding: boolean; stage?: Stage }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<Status>(initialStage === 'closed' ? 'closed' : 'open')
  const [stage, setStage] = useState<Stage | ''>(initialStage ?? '')
  const crm = crmOf(vault)
  const today = localDate()

  if (!crm) return <><h1>לקוחות</h1><Locked vault={vault} /></>
  const term = query.trim()
  const shown = sortClients(crm.clients, crm.tasks, today).filter(client =>
    (status === 'all' || (status === 'closed') === (client.stage === 'closed')) &&
    (!stage || client.stage === stage) &&
    (!term || client.name.includes(term) || client.phone.includes(term)))

  return (
    <>
      <div className="title-row">
        <h1>לקוחות</h1>
        {!adding && <a className="pill quick-action" href="#clients/new"><UserPlus size={18} aria-hidden="true" />לקוח חדש</a>}
      </div>
      {adding && <NewClient vault={vault} />}
      <div className="filters">
        <label className="search"><Search size={19} aria-hidden="true" />
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label="חיפוש לקוח" placeholder="שם או טלפון" />
        </label>
      </div>
      <div className="chip-row" role="group" aria-label="סינון לפי סטטוס">
        {(Object.keys(statusLabels) as Status[]).map(item => (
          <button key={item} className="pill" aria-pressed={status === item} onClick={() => setStatus(item)}>{statusLabels[item]}</button>
        ))}
        <label className="stage-filter">
          <span className="visually-hidden">סינון לפי שלב</span>
          <select value={stage} onChange={event => setStage(event.target.value as Stage | '')}>
            <option value="">כל השלבים</option>
            {stages.map(item => <option key={item} value={item}>{stageLabels[item]}</option>)}
          </select>
        </label>
      </div>
      {shown.length === 0 ? <p className="panel quiet section">{crm.clients.length ? 'לא נמצאו לקוחות.' : 'עדיין אין לקוחות. התחל ב„לקוח חדש”.'}</p> :
        <ul className="row-list panel section">{shown.map(client => {
          const reason = attention(client, crm.tasks, today)
          return (
            <li key={client.id}>
              <a className="row-link client-row" href={`#client/${client.id}`}>
                <span className="row-main">
                  <strong>{client.name}</strong>
                  <small>
                    {client.nextStep || 'אין צעד הבא'}
                    {client.nextDate && <> · {dayLabel(client.nextDate)}</>}
                  </small>
                </span>
                <span className="row-side">
                  <StageChip stage={client.stage} />
                  {client.loan && <bdi className="row-amount">{money(client.loan)}</bdi>}
                  {reason && reason !== 'אין צעד הבא' && <span className="attention">{reason}</span>}
                </span>
              </a>
            </li>
          )
        })}</ul>}
    </>
  )
}

function NewClient({ vault }: { vault: Vault }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) return
    const client = { ...blankClient(name), phone: phone.trim() }
    if (await vault.crm(crm => ({ ...crm, clients: [client, ...crm.clients] }))) window.location.hash = `client/${client.id}`
  }

  return (
    <form className="panel calc-form new-client" onSubmit={create}>
      <h2>לקוח חדש</h2>
      <label className="calc-field">שם הלקוח
        <input value={name} maxLength={80} onChange={event => setName(event.target.value)} required autoFocus />
      </label>
      <label className="calc-field">טלפון
        <input type="tel" inputMode="tel" value={phone} maxLength={30} onChange={event => setPhone(event.target.value)} />
      </label>
      <p className="financing-hint">לא שומרים מספר תעודת זהות, כרטיס אשראי או חשבון בנק.</p>
      <div className="entry-actions">
        <button className="calculate-button" type="submit" disabled={vault.busy || !name.trim()}>פתיחת תיק</button>
        <a className="pill secondary-action cancel-link" href="#clients">ביטול</a>
      </div>
      {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
    </form>
  )
}
