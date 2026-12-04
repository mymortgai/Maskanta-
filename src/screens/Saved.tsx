import { useState, type FormEvent } from 'react'
import { Bookmark, LockKeyhole } from 'lucide-react'
import { calculators } from '../catalog'
import type { Entry } from '../storage/cases'
import type { Vault } from '../storage/useVault'
import { native } from '../storage/device'

function entryLabel(data: Entry['data']) {
  if (data.kind === 'mix') return 'תמהיל'
  return calculators.find(item => item.id === data.calculator)?.name
}

export function Saved({ vault, openEntry }: { vault: Vault; openEntry: (entry: Entry) => void }) {
  return (
    <>
      <h1>חישובים שמורים</h1>
      <p className="intro">{native ? 'חישובים ותמהילים מוצפנים במכשיר.' : 'בתצוגת HTML החישובים נשמרים עד סגירת הדף.'}</p>
      {vault.data
        ? <OpenVault vault={vault} entries={vault.data.entries} openEntry={openEntry} />
        : <section className="panel empty">
            <span className="icon-tile blue"><LockKeyhole size={24} /></span>
            <h2>{native ? 'הנתונים נעולים' : 'חישובים שמורים'}</h2>
            <button className="pill mix-action" disabled={vault.busy} onClick={() => void vault.unlock()}>
              {native ? 'פתיחה באמצעות אימות המכשיר' : 'פתיחה'}
            </button>
          </section>}
      {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
    </>
  )
}

function OpenVault({ vault, entries, openEntry }: { vault: Vault; entries: Entry[]; openEntry: (entry: Entry) => void }) {
  const [action, setAction] = useState<{ type: 'rename' | 'delete'; entry: Entry }>()
  const [title, setTitle] = useState('')

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!action) return
    const completed = action.type === 'rename' ? await vault.rename(action.entry, title) : await vault.remove(action.entry)
    if (completed) setAction(undefined)
  }

  return (
    <>
      <div className="entry-actions">
        <a className="back" href="#settings">גיבוי וייבוא</a>
      </div>
      {entries.length === 0 && <section className="panel empty">
        <span className="icon-tile blue"><Bookmark size={24} /></span>
        <h2>אין חישובים שמורים</h2>
      </section>}
      {entries.map(entry => (
        <article className="panel saved-entry" key={entry.id}>
          <h2>{entry.title}</h2>
          <p>{entryLabel(entry.data)}{entry.clientId && vault.data?.clients?.some(client => client.id === entry.clientId) &&
            <> · <a className="inline-link" href={`#client/${entry.clientId}`}>{vault.data.clients.find(client => client.id === entry.clientId)?.name}</a></>}</p>
          <div className="entry-actions">
            <button className="pill mix-action" disabled={vault.busy} onClick={() => openEntry(entry)}>פתיחה</button>
            <button className="pill mix-action" disabled={vault.busy}
              onClick={() => void vault.save(entry.title.slice(0, 70) + ' · עותק', entry.data)}>שכפול</button>
            <button className="pill mix-action" disabled={vault.busy} onClick={() => {
              setTitle(entry.title)
              setAction({ type: 'rename', entry })
            }}>שינוי שם</button>
            <button className="pill mix-action mix-remove" disabled={vault.busy}
              onClick={() => setAction({ type: 'delete', entry })}>מחיקה</button>
          </div>
          {action?.entry.id === entry.id && <form className="calc-form saved-confirm" onSubmit={confirm}>
            {action.type === 'rename'
              ? <label className="calc-field">כותרת חדשה<input maxLength={80} value={title}
                  onChange={event => setTitle(event.target.value)} required /></label>
              : <p>למחוק את „{entry.title}”?</p>}
            <div className="entry-actions">
              <button className="pill mix-action" disabled={vault.busy || (action.type === 'rename' && !title.trim())}
                type="submit">{action.type === 'rename' ? 'עדכון כותרת' : 'אישור מחיקה'}</button>
              <button type="button" className="pill mix-action" disabled={vault.busy} onClick={() => setAction(undefined)}>ביטול</button>
            </div>
          </form>}
        </article>
      ))}
    </>
  )
}
