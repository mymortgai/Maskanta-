import { useState, type FormEvent } from 'react'
import type { EntryData } from '../storage/cases'
import type { Vault } from '../storage/useVault'
import { native } from '../storage/device'

export function SaveEntry({ vault, data }: { vault: Vault; data: EntryData }) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')
  const [saved, setSaved] = useState(false)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim()) return
    const entry = await vault.save(title, data)
    if (entry) {
      setSaved(true)
      setEditing(false)
      setTitle('')
    }
  }

  return (
    <section className="panel save-entry">
      {editing ? <form className="calc-form" onSubmit={save}>
        <label className="calc-field">כותרת או כינוי<input value={title} maxLength={80}
          onChange={event => setTitle(event.target.value)} required /></label>
        <p>השתמש בכינוי בלבד והימנע מפרטים מזהים.</p>
        <div className="entry-actions">
          <button className="pill mix-action" type="submit" disabled={vault.busy || !title.trim()}>שמירה</button>
          <button className="pill mix-action" type="button" disabled={vault.busy} onClick={() => setEditing(false)}>ביטול</button>
        </div>
      </form> : <button className="pill mix-action" type="button" onClick={() => { setSaved(false); setEditing(true) }}>שמירה בתיקים</button>}
      {saved && <p role="status">התיק נשמר. <a href="#saved">לתיקים השמורים</a></p>}
      {!native && <p>בתצוגת HTML נשמרים תרגולים בזיכרון עד סגירת הדף.</p>}
      {editing && vault.error && <p className="form-error" role="alert">{vault.error}</p>}
    </section>
  )
}
