import { KeyRound, ShieldCheck } from 'lucide-react'
import { backupAge, backupDue } from '../storage/workspace'
import { minNewPasscode } from '../storage/webVault'
import { CalculatorCard } from './CalculatorSections'
import { useRef, useState } from 'react'
import { encryptBackup, maxBackupSize, openBackup, type BackupFiles } from '../storage/backup'
import type { VaultData } from '../storage/cases'
import { deviceVault, native } from '../storage/device'
import { writeFile } from '../storage/exportFile'
import type { Vault } from '../storage/useVault'

export function VaultSettings({ vault }: { vault: Vault }) {
  return vault.data ? <BackupActions vault={vault} data={vault.data} /> : null
}

function lastBackupText(data: VaultData) {
  const age = backupAge(data.workspace)
  if (age === undefined) return 'עדיין לא נוצר גיבוי מוצפן.'
  const when = new Date(data.workspace!.lastBackup!).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' })
  return `גיבוי אחרון: ${when}${age === 0 ? ' (היום)' : ` (לפני ${age} ימים)`}`
}

export function PasscodeSettings({ vault }: { vault: Vault }) {
  const [passcode, setPasscode] = useState('')
  const [confirm, setConfirm] = useState('')
  const [done, setDone] = useState(false)
  if (native || !vault.data) return null
  const ready = passcode.length >= minNewPasscode && passcode === confirm
  return (
    <CalculatorCard title="קוד נעילה" icon={KeyRound} color="blue">
      <p className="financing-hint">הכספת ננעלת אחרי 5 דקות ללא פעילות או בלחיצה על המנעול. בחר ביטוי סיסמה של 12 תווים לפחות.</p>
      <form className="calc-form" onSubmit={async event => {
        event.preventDefault()
        if (ready && await vault.changePasscode(passcode)) { setPasscode(''); setConfirm(''); setDone(true) }
      }}>
        <label className="calc-field">קוד חדש<input type="password" autoComplete="new-password" value={passcode} maxLength={128}
          onChange={event => { setDone(false); setPasscode(event.target.value) }} /></label>
        <label className="calc-field">אימות הקוד<input type="password" autoComplete="new-password" value={confirm} maxLength={128}
          onChange={event => setConfirm(event.target.value)} /></label>
        <button className="pill secondary-action" type="submit" disabled={vault.busy || !ready}>החלפת קוד</button>
        {done && <p role="status" className="financing-hint">הקוד הוחלף.</p>}
      </form>
    </CalculatorCard>
  )
}

function BackupActions({ vault, data }: { vault: Vault; data: VaultData }) {
  const picker = useRef<HTMLInputElement>(null)
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState<{ data: VaultData; files: BackupFiles }>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const cryptoAvailable = Boolean(globalThis.crypto?.subtle)
  const disabled = busy || vault.busy

  async function perform(operation: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await operation()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'הפעולה לא הושלמה.')
    } finally {
      setBusy(false)
    }
  }

  function makeBackup() {
    void perform(async () => {
      const files = await vault.files()
      if (!files) return
      const encrypted = await encryptBackup(data, password, files)
      if (await writeFile(`Mashkanta-PRO-backup-${new Date().toISOString().slice(0, 10)}.json`, encrypted)) {
        await vault.workspace(workspace => ({ ...workspace, lastBackup: Date.now() }))
        setMessage('הגיבוי המוצפן נוצר.')
        setPassword('')
      }
    })
  }

  async function stageImport(content: string) {
    const backup = await openBackup(content, password)
    setPending(backup)
    setPassword('')
  }

  function readBackup() {
    if (!native) {
      picker.current?.click()
      return
    }
    void perform(async () => {
      const { content } = await deviceVault.chooseFile()
      if (content !== undefined) await stageImport(content)
    })
  }

  return (
    <CalculatorCard title="גיבוי ושחזור" icon={ShieldCheck} color="mint" id="backup">
      <p className={backupDue(data.workspace, true) ? 'calc-warning' : 'financing-hint'}><strong>{lastBackupText(data)}</strong></p>
      <p className="financing-hint">ללא גיבוי חיצוני, הלקוחות והנתונים עלולים ללכת לאיבוד אם הטלפון מתקלקל. שמור את סיסמת הגיבוי בנפרד.</p>
      {!cryptoAvailable && <p>גיבוי מוצפן זמין רק בדפדפן מעודכן ובחיבור מאובטח (https).</p>}
      {cryptoAvailable && <>
        <label className="calc-field">סיסמת גיבוי
          <input type="password" autoComplete="off" maxLength={256} value={password} dir="ltr"
            onChange={event => setPassword(event.target.value)} disabled={disabled || Boolean(pending)} />
        </label>
        <div className="entry-actions">
          <button className="pill secondary-action" disabled={disabled || password.length < 12 || Boolean(pending)}
            onClick={makeBackup}>יצירת גיבוי מוצפן</button>
          <button className="pill secondary-action" disabled={disabled || !password || Boolean(pending)}
            onClick={readBackup}>בחירת גיבוי לייבוא</button>
        </div>
        {!native && <input type="file" hidden ref={picker} accept=".json,application/json" onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void perform(async () => {
            if (file.size > maxBackupSize) throw new Error('קובץ הגיבוי גדול מדי.')
            await stageImport(await file.text())
          })
        }} />}
      </>}
      {pending && <div className="saved-confirm">
        <p>בגיבוי נמצאו {pending.data.clients?.length ?? 0} לקוחות, {pending.data.entries.length} חישובים ו־{Object.keys(pending.files).length} קבצים מצורפים. ייבוא יחליף את כל הנתונים הנוכחיים ({data.clients?.length ?? 0} לקוחות, {data.entries.length} חישובים).</p>
        <div className="entry-actions">
          <button className="pill secondary-action" disabled={disabled} onClick={() => void perform(async () => {
            if (await vault.replace(pending.data, pending.files)) {
              setPending(undefined)
              setMessage('הגיבוי שוחזר.')
            }
          })}>אישור החלפת הנתונים</button>
          <button className="pill secondary-action" disabled={disabled} onClick={() => setPending(undefined)}>ביטול ייבוא</button>
        </div>
      </div>}
      {message && <p role="status">{message}</p>}
      {(error || vault.error) && <p className="form-error" role="alert">{error || vault.error}</p>}
    </CalculatorCard>
  )
}

// Plain export and full erase, kept apart from the everyday backup.
export function DangerZone({ vault }: { vault: Vault }) {
  const data = vault.data
  const [confirmation, setConfirmation] = useState<'export' | 'erase' | 'erase-final'>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  if (!data) return null
  const disabled = busy || vault.busy
  const empty = !data.entries.length && !data.preferences && !data.clients?.length && !data.tasks?.length && !data.meetings?.length && !data.workspace

  async function perform(operation: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await operation()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'הפעולה לא הושלמה.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel danger-zone" aria-labelledby="danger-heading">
      <h2 id="danger-heading">אזור סכנה</h2>
      <div className="entry-actions">
        <button className="pill secondary-action" disabled={disabled || empty} onClick={() => setConfirmation('export')}>ייצוא לקובץ גלוי</button>
        <button className="pill secondary-action mix-remove" disabled={disabled || empty} onClick={() => setConfirmation('erase')}>מחיקת כל הנתונים</button>
      </div>
      {confirmation && <div className="saved-confirm">
        <p>{confirmation === 'export' ? 'קובץ הנתונים יהיה גלוי לכל מי שיכול לפתוח אותו. לשמירה פרטית עדיף גיבוי מוצפן.'
          : confirmation === 'erase' ? 'למחוק את כל הלקוחות, היומן, המשימות, החישובים וההגדרות? אפשר ליצור גיבוי לפני המחיקה.'
            : 'אישור אחרון למחיקה מלאה של כל הנתונים מהמכשיר.'}</p>
        <div className="entry-actions">
          <button className="pill secondary-action" disabled={disabled} onClick={() => {
            if (confirmation === 'erase') {
              setConfirmation('erase-final')
              return
            }
            void perform(async () => {
              if (confirmation === 'export') {
                const plain = {
                  ...data,
                  clients: data.clients?.map(client => ({
                    ...client,
                    borrowers: client.borrowers.map(borrower => ({ ...borrower, identityNumber: undefined })),
                    documents: client.documents?.map(item => ({ ...item, file: undefined })),
                  })),
                  proposals: data.proposals?.map(offer => ({ ...offer, file: undefined })),
                }
                if (await writeFile('Mashkanta-PRO-data.json', JSON.stringify(plain, null, 2))) setMessage('קובץ הנתונים יוצא.')
              } else if (await vault.erase()) {
                vault.lock()
              }
              setConfirmation(undefined)
            })
          }}>{confirmation === 'export' ? 'אישור ייצוא גלוי' : confirmation === 'erase' ? 'להמשיך למחיקה' : 'מחיקה מלאה'}</button>
          <button className="pill secondary-action" disabled={disabled} onClick={() => setConfirmation(undefined)}>ביטול</button>
        </div>
      </div>}
      {message && <p role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  )
}
