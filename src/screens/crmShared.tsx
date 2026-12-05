import { useState, type FormEvent } from 'react'
import { LockKeyhole } from 'lucide-react'
import { minNewPasscode, minPasscode } from '../storage/webVault'
import type { Vault } from '../storage/useVault'
import { native } from '../storage/device'
import { stageLabels, stages, type Client, type Crm, type Stage } from '../storage/crm'

export function crmOf(vault: Vault): Crm | undefined {
  const data = vault.data
  if (!data) return
  return { clients: data.clients ?? [], meetings: data.meetings ?? [], tasks: data.tasks ?? [], proposals: data.proposals ?? [] }
}

export function LockScreen({ vault, update }: { vault: Vault; update?: () => void }) {
  return (
    <main className="lock-screen">
      <div className="lock-screen-content">
        <div className="brand lock-brand">
          <img src="./binyamin-logo.png" alt="בנימין, יועץ משכנתאות ופיננסי" width={280} height={364} />
        </div>
        {update && <div className="update-bar" role="status">
          <span>גרסה חדשה זמינה.</span>
          <button type="button" className="pill secondary-action" onClick={update}>עדכון עכשיו</button>
        </div>}
        <PasscodeLock vault={vault} standalone />
      </div>
    </main>
  )
}

export function Locked({ vault }: { vault: Vault }) {
  if (!native) return <PasscodeLock vault={vault} />
  return (
    <section className="panel empty">
      <span className="icon-tile blue"><LockKeyhole size={24} aria-hidden="true" /></span>
      <h2>הנתונים נעולים</h2>
      <p>הלקוחות, היומן והמשימות מוצפנים במכשיר.</p>
      <button className="pill secondary-action locked-open" disabled={vault.busy} onClick={() => void vault.unlock()}>
        פתיחה באמצעות אימות המכשיר
      </button>
      {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
    </section>
  )
}

function PasscodeLock({ vault, standalone = false }: { vault: Vault; standalone?: boolean }) {
  const Heading = standalone ? 'h1' : 'h2'
  const [passcode, setPasscode] = useState('')
  const [confirm, setConfirm] = useState('')
  const [forgot, setForgot] = useState(false)
  const creating = vault.exists === false
  const mismatch = creating && confirm.length > 0 && confirm !== passcode
  const ready = passcode.length >= (creating ? minNewPasscode : minPasscode) && (!creating || confirm === passcode)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready) return
    if (await (creating ? vault.create(passcode) : vault.unlockWith(passcode))) {
      setPasscode('')
      setConfirm('')
    }
  }

  if (vault.exists === undefined) return <p className="panel quiet" role="status">טוען…</p>
  return (
    <form className="panel lock-form" onSubmit={submit}>
      <span className="icon-tile blue"><LockKeyhole size={24} aria-hidden="true" /></span>
      <Heading>{creating ? 'יצירת קוד נעילה' : 'הנתונים נעולים'}</Heading>
      <p>{creating
        ? `הלקוחות, היומן והמשימות יישמרו מוצפנים בדפדפן הזה בלבד. בחר ביטוי סיסמה של ${minNewPasscode} תווים לפחות. בלי הקוד אי אפשר לשחזר את הנתונים, אלא מגיבוי.`
        : 'הזן את קוד הנעילה כדי לפתוח את הנתונים.'}</p>
      <label className="calc-field">קוד נעילה
        <input type="password" autoComplete={creating ? 'new-password' : 'current-password'}
          value={passcode} maxLength={128} onChange={event => setPasscode(event.target.value)} />
      </label>
      {creating && <label className="calc-field">אימות הקוד
        <input type="password" autoComplete="new-password"
          value={confirm} maxLength={128} aria-invalid={mismatch} onChange={event => setConfirm(event.target.value)} />
      </label>}
      {mismatch && <p className="form-error">הקודים אינם זהים.</p>}
      <button className="calculate-button" type="submit" disabled={vault.busy || !ready}>
        {vault.busy ? 'פותח…' : creating ? 'יצירה ופתיחה' : 'פתיחה'}
      </button>
      {vault.error && <p className="form-error" role="alert">{vault.error}</p>}
      {!creating && (forgot ? <div className="saved-confirm">
        <p>בלי הקוד אי אפשר לפענח את הנתונים. אפשר למחוק אותם מהדפדפן הזה, ליצור קוד חדש ולשחזר מגיבוי בהגדרות.</p>
        <div className="entry-actions">
          <button type="button" className="pill secondary-action mix-remove" disabled={vault.busy} onClick={() => void vault.reset()}>מחיקת הנתונים מהדפדפן</button>
          <button type="button" className="pill secondary-action" onClick={() => setForgot(false)}>ביטול</button>
        </div>
      </div> : <button type="button" className="pill secondary-action quiet-link" onClick={() => setForgot(true)}>שכחתי את הקוד</button>)}
    </form>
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
