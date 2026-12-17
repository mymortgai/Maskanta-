import { useState, type FormEvent } from 'react'
import type { EntryData } from '../storage/cases'
import type { Vault } from '../storage/useVault'
import { blankClient, maxCaseMixes, newId, saveCaseMix } from '../storage/crm'

const newClient = 'new'

// Saves a calculation, to the case it was opened from or to a chosen (or new) client.
export function SaveEntry({ vault, data, client }: { vault: Vault; data: EntryData; client?: { id: string; name: string } }) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')
  const [saved, setSaved] = useState<string>()
  const [clientId, setClientId] = useState('')
  const [clientName, setClientName] = useState('')
  const [full, setFull] = useState(false)
  const clients = (vault.data?.clients ?? []).filter(item => item.stage !== 'closed')
  const ready = title.trim() && (clientId !== newClient || clientName.trim())

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready) return
    let target = client?.id ?? clientId
    if (!client && clientId === newClient) {
      const created = blankClient(clientName, Date.now())
      if (!await vault.crm(crm => ({ ...crm, clients: [created, ...crm.clients] }))) return
      target = created.id
    }
    // A mix saved to a case joins the case's mixes, where one is chosen for submission.
    let done
    if (data.kind === 'mix' && target) {
      const mix: Partial<typeof data> = { ...data }
      delete mix.kind
      if ((vault.data?.proposals ?? []).filter(item => item.clientId === target && !item.bank).length >= maxCaseMixes) {
        setFull(true)
        return
      }
      done = await vault.crm(crm => saveCaseMix(crm, target, newId(), mix as Omit<typeof data, 'kind'>, title))
    } else done = await vault.save(title, data, target || undefined)
    if (done) {
      setSaved(target)
      setEditing(false)
      setTitle('')
      setClientId('')
      setClientName('')
    }
  }

  return (
    <section className="panel save-entry">
      {editing ? <form className="calc-form" onSubmit={save}>
        <label className="calc-field">שם החישוב<input value={title} maxLength={80}
          onChange={event => setTitle(event.target.value)} required /></label>
        {!vault.data && <p>כדי לשמור יש לפתוח קודם את הנתונים עם קוד הנעילה (במסך „היום”).</p>}
        {client ? <p>יישמר בתיק של {client.name}.</p> : vault.data ? <>
          <label className="calc-field">שיוך לתיק לקוח
            <select value={clientId} onChange={event => setClientId(event.target.value)}>
              <option value="">ללא לקוח</option>
              {clients.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              <option value={newClient}>+ לקוח חדש</option>
            </select>
          </label>
          {clientId === newClient && <label className="calc-field">שם הלקוח
            <input value={clientName} maxLength={80} onChange={event => setClientName(event.target.value)} required /></label>}
        </> : <p>כדי לשייך לתיק לקוח, יש לפתוח את הנתונים בשמירה.</p>}
        <div className="entry-actions">
          <button className="pill secondary-action" type="submit" disabled={vault.busy || !ready}>שמירה</button>
          <button className="pill secondary-action" type="button" disabled={vault.busy} onClick={() => setEditing(false)}>ביטול</button>
        </div>
      </form> : <button className="pill secondary-action" type="button" onClick={() => { setSaved(undefined); setFull(false); setEditing(true) }}>
        {client ? 'שמירה בתיק הלקוח' : 'שמירה לתיק…'}
      </button>}
      {full && <p className="form-error" role="alert">בתיק כבר יש {maxCaseMixes} תמהילים. יש למחוק תמהיל בתיק לפני שמירה של תמהיל נוסף.</p>}
      {saved !== undefined && <p role="status">{saved && data.kind === 'mix' ? 'התמהיל נשמר בתמהילי התיק.' : 'החישוב נשמר.'} {saved && data.kind === 'mix' ? <a href={`#client/${saved}/mixes`}>לתיק הלקוח</a> : <a href="#saved">לחישובים השמורים</a>}</p>}
      {editing && vault.error && <p className="form-error" role="alert">{vault.error}</p>}
    </section>
  )
}
