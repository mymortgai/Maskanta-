import { useState, type FormEvent } from 'react'
import type { EntryData } from '../storage/cases'
import type { Vault } from '../storage/useVault'
import { native } from '../storage/device'

export function SaveEntry({ vault, data }: { vault: Vault; data: EntryData }) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')
  const [saved, setSaved] = useState(false)
  const [clientId, setClientId] = useState('')
  const clients = (vault.data?.clients ?? []).filter(client => client.stage !== 'closed')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim()) return
    const entry = await vault.save(title, data, clientId || undefined)
    if (entry) {
      setSaved(true)
      setEditing(false)
      setTitle('')
    }
  }

  return (
    <section className="panel save-entry">
      {editing ? <form className="calc-form" onSubmit={save}>
        <label className="calc-field">שם החישוב<input value={title} maxLength={80}
          onChange={event => setTitle(event.target.value)} required /></label>
        {!native && !vault.data && <p>כדי לשמור יש לפתוח קודם את הנתונים עם קוד הנעילה (במסך „היום”).</p>}
        {vault.data ? <label className="calc-field">שיוך לתיק לקוח
          <select value={clientId} onChange={event => setClientId(event.target.value)}>
            <option value="">ללא לקוח</option>
            {clients.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
        </label> : <p>כדי לשייך לתיק לקוח, יש לפתוח את הנתונים בשמירה.</p>}
        <div className="entry-actions">
          <button className="pill mix-action" type="submit" disabled={vault.busy || !title.trim()}>שמירה</button>
          <button className="pill mix-action" type="button" disabled={vault.busy} onClick={() => setEditing(false)}>ביטול</button>
        </div>
      </form> : <button className="pill mix-action" type="button" onClick={() => { setSaved(false); setEditing(true) }}>שמירה</button>}
      {saved && <p role="status">החישוב נשמר. <a href={clientId ? `#client/${clientId}` : '#saved'}>{clientId ? 'לתיק הלקוח' : 'לחישובים השמורים'}</a></p>}
      {editing && vault.error && <p className="form-error" role="alert">{vault.error}</p>}
    </section>
  )
}
