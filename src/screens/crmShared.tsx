import { LockKeyhole } from 'lucide-react'
import type { Vault } from '../storage/useVault'
import { native } from '../storage/device'
import { stageLabels, stages, type Client, type Crm, type Stage } from '../storage/crm'

export function crmOf(vault: Vault): Crm | undefined {
  const data = vault.data
  if (!data) return
  return { clients: data.clients ?? [], meetings: data.meetings ?? [], tasks: data.tasks ?? [], proposals: data.proposals ?? [] }
}

export function Locked({ vault }: { vault: Vault }) {
  return (
    <section className="panel empty">
      <span className="icon-tile blue"><LockKeyhole size={24} aria-hidden="true" /></span>
      <h2>הנתונים נעולים</h2>
      <p>{native ? 'הלקוחות, היומן והמשימות מוצפנים במכשיר.' : 'בתצוגת HTML הנתונים נשמרים עד סגירת הדף.'}</p>
      <button className="pill mix-action locked-open" disabled={vault.busy} onClick={() => void vault.unlock()}>
        {native ? 'פתיחה באמצעות אימות המכשיר' : 'פתיחה'}
      </button>
      {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
    </section>
  )
}

export function money(value: string) {
  const number = Number(value)
  return value && Number.isFinite(number) ? `${number.toLocaleString('he-IL')} ₪` : ''
}

export function dayLabel(date: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'numeric' }) {
  return new Date(date + 'T12:00:00').toLocaleDateString('he-IL', options)
}

export function StageChip({ stage }: { stage: Stage }) {
  return <span className={`stage-chip${stage === 'closed' ? ' closed' : ''}`}>{stageLabels[stage]}</span>
}

export function StageBar({ stage }: { stage: Stage }) {
  const position = stages.indexOf(stage)
  return (
    <div className="stage-bar" role="img" aria-label={`שלב ${position + 1} מתוך ${stages.length}: ${stageLabels[stage]}`}>
      {stages.map((item, index) => <span key={item} className={index <= position ? 'done' : undefined} />)}
    </div>
  )
}

export function clientName(clients: Client[], id?: string) {
  return id ? clients.find(client => client.id === id)?.name : undefined
}
